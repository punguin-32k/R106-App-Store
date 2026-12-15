/* netacc CGI —— 网络加速插件后端（挂在固件通用网关 /do/ext/netacc/... 下）
 *
 * 请求环境变量由 v510ctl /do/ext 网关提供：
 *   EXT_METHOD  EXT_PATH  EXT_QUERY  EXT_BODY_FILE  EXT_CONTENT_LENGTH
 * 路径：
 *   /acclat     GET                      → accelctl latget
 *   /accel      GET / POST {action:...}   → status / start|stop|restart|setmode|setauto|latency|setlat
 *   /accelinfo  GET / POST {i:n}          → subinfo / setnode
 *   /accelsub   POST {action:add|del|rename|switch,...}
 * 响应统一 JSON（直接打 stdout）。核心逻辑还是包内 /usr/bin/accelctl。
 */
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/wait.h>

#define ACCELCTL "/usr/bin/accelctl"

static char body[65536];

static void slurp_body(void)
{
    const char *f = getenv("EXT_BODY_FILE");
    FILE *fp;
    size_t n;

    body[0] = 0;
    if (!f || !f[0]) return;
    fp = fopen(f, "rb");
    if (!fp) return;
    n = fread(body, 1, sizeof(body) - 1, fp);
    body[n] = 0;
    fclose(fp);
}

static int json_get(const char *js, const char *key, char *out, int cap)
{
    char pat[128];
    const char *p;
    int n = 0;

    out[0] = 0;
    if (!js) return 0;
    snprintf(pat, sizeof(pat), "\"%s\"", key);
    p = strstr(js, pat);
    if (!p) return 0;
    p = strchr(p + strlen(pat), ':');
    if (!p) return 0;
    p++;
    while (*p == ' ' || *p == '\t') p++;
    if (*p == '"') {
        p++;
        while (*p && *p != '"' && n < cap - 1) {
            if (*p == '\\' && p[1]) p++;
            out[n++] = *p++;
        }
    } else {
        while (*p && *p != ',' && *p != '}' && n < cap - 1) out[n++] = *p++;
    }
    out[n] = 0;
    return 1;
}

/* 跑 accelctl，把 stdout 的 JSON 原样打出去（与原来 ctl 的 reply_json_text 一致） */
static void run_json(const char *cmd)
{
    static char out[65536];
    FILE *fp = popen(cmd, "r");
    size_t n = 0;
    char *t, *e;

    if (!fp) {
        fputs("{\"retcode\":1,\"msg\":\"popen failed\"}", stdout);
        return;
    }
    n = fread(out, 1, sizeof(out) - 1, fp);
    out[n] = 0;
    pclose(fp);

    t = out;
    while (*t == ' ' || *t == '\n' || *t == '\r' || *t == '\t') t++;
    e = t + strlen(t);
    while (e > t && (e[-1] == '\n' || e[-1] == '\r' || e[-1] == ' ' || e[-1] == '\t')) *--e = 0;
    if (*t != '{' && *t != '[') {
        fputs("{\"retcode\":1,\"msg\":\"not json\"}", stdout);
        return;
    }
    fputs(t, stdout);
}

static void spawn_bg(const char *cmd, const char *logp)
{
    char c[1600];

    snprintf(c, sizeof(c),
             "setsid sh -c '%s >> %s 2>&1' </dev/null >/dev/null 2>&1 &", cmd, logp);
    if (system(c) != 0) { /* 忽略 */ }
}

int main(void)
{
    const char *method = getenv("EXT_METHOD");
    const char *path = getenv("EXT_PATH");
    char act[32] = "", v1[768], v2[256], mode[16], si[16];
    char cmd[1536];

    if (!method) method = "GET";
    if (!path) path = "";
    if (access(ACCELCTL, X_OK) != 0) {
        fputs("{\"retcode\":1,\"msg\":\"网络加速未安装\"}", stdout);
        return 0;
    }
    slurp_body();

    /* ---- 延迟结果 ---- */
    if (!strcmp(path, "/acclat")) {
        snprintf(cmd, sizeof(cmd), "%s latget 2>&1", ACCELCTL);
        run_json(cmd);
        return 0;
    }

    /* ---- 订阅 / 节点信息 ---- */
    if (!strcmp(path, "/accelinfo")) {
        if (!strcmp(method, "POST")) {
            si[0] = 0;
            json_get(body, "i", si, sizeof(si));
            if (!si[0]) { fputs("{\"retcode\":1,\"msg\":\"need i\"}", stdout); return 0; }
            snprintf(cmd, sizeof(cmd), "%s setnode '%s' 2>&1", ACCELCTL, si);
            run_json(cmd);
            return 0;
        }
        snprintf(cmd, sizeof(cmd), "%s subinfo 2>&1", ACCELCTL);
        run_json(cmd);
        return 0;
    }

    /* ---- 订阅管理 ---- */
    if (!strcmp(path, "/accelsub")) {
        if (!json_get(body, "action", act, sizeof(act))) act[0] = 0;
        if (!act[0]) { fputs("{\"retcode\":1,\"msg\":\"need action\"}", stdout); return 0; }

        if (!strcmp(act, "add")) {
            char url[768] = "", name[128] = "";
            json_get(body, "url", url, sizeof(url));
            json_get(body, "name", name, sizeof(name));
            if (!url[0]) { fputs("{\"retcode\":1,\"msg\":\"need url\"}", stdout); return 0; }
            snprintf(cmd, sizeof(cmd), "%s subadd \"%s\" '%s'", ACCELCTL, url, name);
            spawn_bg(cmd, "/var/volatile/accelsub.log");
            fputs("{\"retcode\":0,\"msg\":\"ok\"}", stdout);
            return 0;
        }
        if (!strcmp(act, "del") || !strcmp(act, "switch")) {
            si[0] = 0;
            json_get(body, "id", si, sizeof(si));
            if (!si[0]) { fputs("{\"retcode\":1,\"msg\":\"need id\"}", stdout); return 0; }
            snprintf(cmd, sizeof(cmd), "%s %s '%s' 2>&1", ACCELCTL,
                     !strcmp(act, "del") ? "subdel" : "subswitch", si);
            run_json(cmd);
            return 0;
        }
        if (!strcmp(act, "rename")) {
            char nm[128] = "";
            si[0] = 0;
            json_get(body, "id", si, sizeof(si));
            json_get(body, "name", nm, sizeof(nm));
            if (!si[0]) { fputs("{\"retcode\":1,\"msg\":\"need id\"}", stdout); return 0; }
            snprintf(cmd, sizeof(cmd), "%s subrename '%s' '%s' 2>&1", ACCELCTL, si, nm);
            run_json(cmd);
            return 0;
        }
        fputs("{\"retcode\":1,\"msg\":\"unknown sub action\"}", stdout);
        return 0;
    }

    /* ---- 主状态 / 动作 ---- */
    if (!strcmp(path, "/accel") || path[0] == 0) {
        if (!strcmp(method, "GET") || !body[0]) {
            snprintf(cmd, sizeof(cmd), "%s status 2>&1", ACCELCTL);
            run_json(cmd);
            return 0;
        }
        act[0] = 0;
        json_get(body, "action", act, sizeof(act));
        if (!act[0]) { fputs("{\"retcode\":1,\"msg\":\"need action\"}", stdout); return 0; }

        if (!strcmp(act, "start") || !strcmp(act, "stop") || !strcmp(act, "restart")) {
            snprintf(cmd, sizeof(cmd), "%s %s 2>&1", ACCELCTL, act);
            run_json(cmd);
            return 0;
        }
        if (!strcmp(act, "setmode")) {
            mode[0] = 0;
            json_get(body, "mode", mode, sizeof(mode));
            if (strcmp(mode, "global") && strcmp(mode, "rule")) {
                fputs("{\"retcode\":1,\"msg\":\"mode must be global|rule\"}", stdout);
                return 0;
            }
            snprintf(cmd, sizeof(cmd), "%s setmode '%s' 2>&1", ACCELCTL, mode);
            run_json(cmd);
            return 0;
        }
        if (!strcmp(act, "setauto")) {
            char sa[16] = "";
            int n;
            json_get(body, "autostart", sa, sizeof(sa));
            n = (!strcmp(sa, "1") || !strcmp(sa, "true") || !strcmp(sa, "on")) ? 1 : 0;
            snprintf(cmd, sizeof(cmd), "%s setauto %d 2>&1", ACCELCTL, n);
            run_json(cmd);
            return 0;
        }
        if (!strcmp(act, "latency")) {
            snprintf(cmd, sizeof(cmd), "%s latstart 2>&1", ACCELCTL);
            run_json(cmd);
            return 0;
        }
        if (!strcmp(act, "setlat")) {
            char iv[16] = "";
            json_get(body, "interval", iv, sizeof(iv));
            snprintf(cmd, sizeof(cmd), "%s setlat '%s' 2>&1", ACCELCTL, iv);
            run_json(cmd);
            return 0;
        }
        fputs("{\"retcode\":1,\"msg\":\"unknown action\"}", stdout);
        return 0;
    }

    (void)v1; (void)v2;
    fputs("{\"retcode\":404,\"msg\":\"no such netacc endpoint\"}", stdout);
    return 0;
}

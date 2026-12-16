/* netacc CGI —— 网络加速插件后端（挂在固件通用网关 /action/api/ext/netacc/... 下）
 *
 * 请求环境变量由 v510ctl /action/api/ext 网关提供：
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

/* ★ P040：cmd 自身带单引号（accelctl 参数），塞进 sh -c '...' 前必须把 ' 转义成 '\''，
   否则外层提前闭合：命令被改写，且 URL/名称里的 shell 元字符会被执行。 */
static void spawn_bg(const char *cmd, const char *logp)
{
    char e[2400], c[2800];
    const char *p;
    int i = 0;

    for (p = cmd; *p && i < (int)sizeof(e) - 5; p++) {
        if (*p == '\'') { memcpy(e + i, "'\\''", 4); i += 4; }
        else e[i++] = *p;
    }
    e[i] = 0;
    snprintf(c, sizeof(c),
             "setsid sh -c '%s >> %s 2>&1' </dev/null >/dev/null 2>&1 &", e, logp);
    if (system(c) != 0) { /* 忽略 */ }
}

/* ---- 拼 shell 命令前的参数校验（★ P040：防订阅名/URL 注入） ---- */
static int accel_digits(const char *s)
{
    if (!s || !s[0]) return 0;
    for (; *s; s++) if (*s < '0' || *s > '9') return 0;
    return 1;
}

/* s → shell 单引号串（内部 ' 写成 '\''）；含控制字符/放不下返回 -1 */
static int accel_shq(char *out, int cap, const char *s)
{
    int o = 0;
    unsigned char c;

    if (!s) s = "";
    if (o + 1 >= cap) return -1;
    out[o++] = '\'';
    for (; (c = (unsigned char)*s); s++) {
        if (c < 0x20 || c == 0x7f) return -1;
        if (c == '\'') {
            if (o + 4 >= cap) return -1;
            memcpy(out + o, "'\\''", 4);
            o += 4;
        } else {
            if (o + 1 >= cap) return -1;
            out[o++] = (char)c;
        }
    }
    if (o + 1 >= cap) return -1;
    out[o++] = '\'';
    out[o] = 0;
    return o;
}

int main(void)
{
    const char *method = getenv("EXT_METHOD");
    const char *path = getenv("EXT_PATH");
    char act[32] = "", mode[16], si[16];
    char cmd[2688];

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
            if (!accel_digits(si)) { fputs("{\"retcode\":1,\"msg\":\"bad i\"}", stdout); return 0; }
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
            char url[512] = "", name[128] = "", qu[2048], qn[512];
            json_get(body, "url", url, sizeof(url));
            json_get(body, "name", name, sizeof(name));
            if (!url[0]) { fputs("{\"retcode\":1,\"msg\":\"need url\"}", stdout); return 0; }
            if (strlen(url) > 400) { fputs("{\"retcode\":1,\"msg\":\"URL 太长\"}", stdout); return 0; }
            if (strlen(name) > 96) { fputs("{\"retcode\":1,\"msg\":\"名称太长\"}", stdout); return 0; }
            if (accel_shq(qu, sizeof(qu), url) < 0 || accel_shq(qn, sizeof(qn), name) < 0) {
                fputs("{\"retcode\":1,\"msg\":\"参数含非法字符\"}", stdout);
                return 0;
            }
            snprintf(cmd, sizeof(cmd), "%s subadd %s %s", ACCELCTL, qu, qn);
            spawn_bg(cmd, "/var/volatile/accelsub.log");
            fputs("{\"retcode\":0,\"msg\":\"ok\"}", stdout);
            return 0;
        }
        if (!strcmp(act, "del") || !strcmp(act, "switch")) {
            si[0] = 0;
            json_get(body, "id", si, sizeof(si));
            if (!accel_digits(si)) { fputs("{\"retcode\":1,\"msg\":\"bad id\"}", stdout); return 0; }
            snprintf(cmd, sizeof(cmd), "%s %s '%s' 2>&1", ACCELCTL,
                     !strcmp(act, "del") ? "subdel" : "subswitch", si);
            run_json(cmd);
            return 0;
        }
        if (!strcmp(act, "rename")) {
            char nm[128] = "", qn[512];
            si[0] = 0;
            json_get(body, "id", si, sizeof(si));
            json_get(body, "name", nm, sizeof(nm));
            if (!accel_digits(si)) { fputs("{\"retcode\":1,\"msg\":\"bad id\"}", stdout); return 0; }
            if (!nm[0]) { fputs("{\"retcode\":1,\"msg\":\"need name\"}", stdout); return 0; }
            if (strlen(nm) > 96) { fputs("{\"retcode\":1,\"msg\":\"名称太长\"}", stdout); return 0; }
            if (accel_shq(qn, sizeof(qn), nm) < 0) {
                fputs("{\"retcode\":1,\"msg\":\"参数含非法字符\"}", stdout);
                return 0;
            }
            snprintf(cmd, sizeof(cmd), "%s subrename '%s' %s 2>&1", ACCELCTL, si, qn);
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
            if (!accel_digits(iv)) { fputs("{\"retcode\":1,\"msg\":\"bad interval\"}", stdout); return 0; }
            snprintf(cmd, sizeof(cmd), "%s setlat '%s' 2>&1", ACCELCTL, iv);
            run_json(cmd);
            return 0;
        }
        fputs("{\"retcode\":1,\"msg\":\"unknown action\"}", stdout);
        return 0;
    }

    fputs("{\"retcode\":404,\"msg\":\"no such netacc endpoint\"}", stdout);
    return 0;
}

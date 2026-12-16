/* wallpaper CGI —— 网页背景插件后端（挂在固件通用网关 /action/api/ext/wallpaper/... 下）
 *
 * 由 v510ctl 的 /action/api/ext 网关 fork+exec，请求信息走环境变量：
 *   EXT_METHOD        GET / POST
 *   EXT_PATH          /webbg | /webtheme | /style.css
 *   EXT_QUERY         delete=1 等
 *   EXT_BODY_FILE     请求体临时文件（上传图片 / 表单）
 * 响应：JSON 直接打 stdout；CSS 前加一行 "Content-Type: text/css; charset=utf-8" + 空行。
 *
 * 之前这些代码在固件 v510ctl.c 里（ep_webbg_* / ep_webtheme），P039 搬到插件包内，
 * 固件不再知道"网页背景"这个业务。图片和配置路径保持不变：
 *   /m_webui/webui/images/webbg_custom.{png,jpg}
 *   /mnt/data/meig/etc/svc/webbg.cfg   （left right glass menu top）
 */
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/stat.h>

#define WEBBG_DIR  "/m_webui/webui/images"
#define WEBBG_PNG  WEBBG_DIR "/webbg_custom.png"
#define WEBBG_JPG  WEBBG_DIR "/webbg_custom.jpg"
#define WEBBG_CFG  "/mnt/data/meig/etc/svc/webbg.cfg"
#define WEBBG_MAXB (3 * 1024 * 1024)

static char body[WEBBG_MAXB + 16];
static long bodylen;

static long slurp_body(void)
{
    const char *f = getenv("EXT_BODY_FILE");
    FILE *fp;
    long n;

    bodylen = 0;
    body[0] = 0;
    if (!f || !f[0]) return 0;
    fp = fopen(f, "rb");
    if (!fp) return 0;
    fseek(fp, 0, SEEK_END);
    n = ftell(fp);
    if (n < 0) n = 0;
    {
        long total = n;
        long rd = n > WEBBG_MAXB ? WEBBG_MAXB : n;
        rewind(fp);
        if (rd > 0 && fread(body, 1, (size_t)rd, fp) != (size_t)rd) rd = 0;
        body[rd] = 0;
        bodylen = rd < total ? total : rd;   /* 超限时把真实大小留给调用方判断 */
    }
    fclose(fp);
    return bodylen;
}

static int write_bin(const char *path, const char *data, long n)
{
    char tmp[512];
    FILE *fp;

    snprintf(tmp, sizeof(tmp), "%s.tmp", path);
    fp = fopen(tmp, "wb");
    if (!fp) return -1;
    if (n > 0 && fwrite(data, 1, (size_t)n, fp) != (size_t)n) {
        fclose(fp);
        unlink(tmp);
        return -1;
    }
    fclose(fp);
    if (rename(tmp, path) != 0) { unlink(tmp); return -1; }
    return 0;
}

static const char *webbg_path(long *sz, long *mt)
{
    static const char *cand[] = { WEBBG_PNG, WEBBG_JPG };
    struct stat st;
    int i;

    for (i = 0; i < 2; i++) {
        if (stat(cand[i], &st) == 0 && S_ISREG(st.st_mode) && st.st_size > 0) {
            if (sz) *sz = (long)st.st_size;
            if (mt) *mt = (long)st.st_mtime;
            return cand[i];
        }
    }
    return NULL;
}

static void webbg_theme(int *left, int *right)
{
    char b[64] = "";
    FILE *f = fopen(WEBBG_CFG, "rb");
    int l = 62, r = 88;

    if (f) {
        size_t n = fread(b, 1, sizeof(b) - 1, f);
        b[n] = 0;
        fclose(f);
        sscanf(b, "%d %d", &l, &r);
    }
    if (l < 0) l = 0; if (l > 100) l = 100;
    if (r < 0) r = 0; if (r > 100) r = 100;
    if (left) *left = l;
    if (right) *right = r;
}

static void webbg_flags(int *glass, int *menu, int *top)
{
    char b[64] = "";
    FILE *f = fopen(WEBBG_CFG, "rb");
    int l = 62, r = 88, g = 1, m = 1, t = 1, n = 0;

    if (f) {
        size_t got = fread(b, 1, sizeof(b) - 1, f);
        b[got] = 0;
        fclose(f);
        n = sscanf(b, "%d %d %d %d %d", &l, &r, &g, &m, &t);
    }
    if (n < 5) { g = 1; m = 1; t = 1; }
    if (glass) *glass = g ? 1 : 0;
    if (menu)  *menu  = m ? 1 : 0;
    if (top)   *top   = t ? 1 : 0;
}

static void out_css(const char *css)
{
    fputs("Content-Type: text/css; charset=utf-8\r\n\r\n", stdout);
    if (css && *css) fputs(css, stdout);
}

static void build_css(void)
{
    static char css[3072];
    long sz = 0;
    int l, r, glass = 1, menu = 1, top = 1;
    char segm[320], segt[220], segc[768];
    const char *p = webbg_path(&sz, NULL);

    if (!p) { out_css(""); return; }
    webbg_theme(&l, &r);
    webbg_flags(&glass, &menu, &top);

    if (menu)
        snprintf(segm, sizeof(segm),
            ".container-left{background:linear-gradient(rgba(22,80,130,.80),rgba(79,167,185,.78)) !important;}\n");
    else
        segm[0] = 0;

    if (top)
        snprintf(segt, sizeof(segt), ".header{background:rgba(15,43,80,.88) !important;}\n");
    else
        segt[0] = 0;

    if (glass)
        snprintf(segc, sizeof(segc),
            ".content-box-home{background:transparent !important;border-color:transparent !important;"
            "box-shadow:none !important;}\n"
            ".content-box:not(.content-box-home),.home_div,.home_div_clients{"
            "background:rgba(255,255,255,.90) !important;"
            "-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);"
            "box-shadow:0 6px 26px rgba(16,48,72,.12) !important;"
            "border-color:rgba(192,192,192,.6) !important;}\n");
    else
        segc[0] = 0;

    snprintf(css, sizeof(css),
        "html,body{background:linear-gradient(rgb(22,%d,%d),rgb(79,%d,%d)) fixed !important;}\n"
        "html,body{background-image:url('%s?t=%ld') !important;"
        "background-size:cover !important;background-position:center center !important;"
        "background-repeat:no-repeat !important;background-attachment:fixed !important;}\n"
        ".containerDiv{background:transparent !important;}\n"
        "%s%s"
        ".container-right{background:transparent !important;}\n"
        "%s",
        60 + l / 3, 100 + r / 3, 120 + r / 2, 150 + r / 4,
        !strcmp(p, WEBBG_PNG) ? "/images/webbg_custom.png" : "/images/webbg_custom.jpg", sz,
        segm, segt, segc);
    out_css(css);
}

static void ep_status(void)
{
    char j[320];
    long sz = 0, mt = 0;
    int l, r, glass = 1, menu = 1, top = 1;
    const char *p = webbg_path(&sz, &mt);

    webbg_theme(&l, &r);
    webbg_flags(&glass, &menu, &top);
    snprintf(j, sizeof(j),
        "{\"retcode\":0,\"exists\":%d,\"size\":%ld,\"mtime\":%ld,\"max\":%d,"
        "\"left\":%d,\"right\":%d,\"png\":%d,"
        "\"glass\":%d,\"menu\":%d,\"top\":%d}",
        p ? 1 : 0, sz, mt, WEBBG_MAXB, l, r, (p && !strcmp(p, WEBBG_PNG)) ? 1 : 0,
        glass, menu, top);
    fputs(j, stdout);
}

static void ep_upload(void)
{
    char j[96];

    if (bodylen <= 0 || bodylen > WEBBG_MAXB) {
        fputs("{\"retcode\":1,\"msg\":\"bad size\"}", stdout);
        return;
    }
    if (bodylen >= 8 && (unsigned char)body[0] == 0x89 && body[1] == 'P' &&
        body[2] == 'N' && body[3] == 'G') {
        unlink(WEBBG_JPG);
        if (write_bin(WEBBG_PNG, body, bodylen) != 0) {
            fputs("{\"retcode\":1,\"msg\":\"write failed\"}", stdout);
            return;
        }
    } else if (bodylen >= 3 && (unsigned char)body[0] == 0xFF && (unsigned char)body[1] == 0xD8) {
        unlink(WEBBG_PNG);
        if (write_bin(WEBBG_JPG, body, bodylen) != 0) {
            fputs("{\"retcode\":1,\"msg\":\"write failed\"}", stdout);
            return;
        }
    } else {
        fputs("{\"retcode\":1,\"msg\":\"only PNG/JPEG\"}", stdout);
        return;
    }
    snprintf(j, sizeof(j), "{\"retcode\":0,\"size\":%ld}", bodylen);
    fputs(j, stdout);
}

static int url_decode(const char *in, char *out, int cap)
{
    int o = 0;
    while (*in && o < cap - 1) {
        if (*in == '%' && in[1] && in[2]) {
            char h[3] = { in[1], in[2], 0 };
            out[o++] = (char)strtol(h, NULL, 16);
            in += 3;
        } else if (*in == '+') {
            out[o++] = ' ';
            in++;
        } else {
            out[o++] = *in++;
        }
    }
    out[o] = 0;
    return o;
}

static int form_get(const char *b, const char *key, char *out, int cap)
{
    int klen = (int)strlen(key);
    const char *p = b;

    out[0] = 0;
    while (p && *p) {
        if (!strncmp(p, key, klen) && p[klen] == '=') {
            const char *v = p + klen + 1;
            int n = 0;
            char tmp[256];
            while (v[n] && v[n] != '&' && n < (int)sizeof(tmp) - 1) n++;
            memcpy(tmp, v, n);
            tmp[n] = 0;
            url_decode(tmp, out, cap);
            return 1;
        }
        while (*p && *p != '&') p++;
        if (*p == '&') p++;
    }
    return 0;
}

static void ep_theme(void)
{
    char ls[16], rs[16], gs[8], ms[8], ts[8], buf[96], j[160];
    int l, r, g, m, t;
    int cur_l, cur_r, cg, cm, ct;
    FILE *f;

    webbg_theme(&cur_l, &cur_r);
    webbg_flags(&cg, &cm, &ct);
    if (!form_get(body, "left",  ls, sizeof(ls))) snprintf(ls, sizeof(ls), "%d", cur_l);
    if (!form_get(body, "right", rs, sizeof(rs))) snprintf(rs, sizeof(rs), "%d", cur_r);
    if (!form_get(body, "glass", gs, sizeof(gs))) snprintf(gs, sizeof(gs), "%d", cg);
    if (!form_get(body, "menu",  ms, sizeof(ms))) snprintf(ms, sizeof(ms), "%d", cm);
    if (!form_get(body, "top",   ts, sizeof(ts))) snprintf(ts, sizeof(ts), "%d", ct);
    l = atoi(ls); r = atoi(rs);
    if (l < 0) l = 0; if (l > 100) l = 100;
    if (r < 0) r = 0; if (r > 100) r = 100;
    g = atoi(gs) ? 1 : 0;
    m = atoi(ms) ? 1 : 0;
    t = atoi(ts) ? 1 : 0;
    snprintf(buf, sizeof(buf), "%d %d %d %d %d\n", l, r, g, m, t);
    f = fopen(WEBBG_CFG, "w");
    if (!f) {
        fputs("{\"retcode\":20,\"msg\":\"cannot write webbg.cfg\"}", stdout);
        return;
    }
    fputs(buf, f);
    fclose(f);
    snprintf(j, sizeof(j),
             "{\"retcode\":0,\"left\":%d,\"right\":%d,\"glass\":%d,\"menu\":%d,\"top\":%d}",
             l, r, g, m, t);
    fputs(j, stdout);
}

int main(void)
{
    const char *method = getenv("EXT_METHOD");
    const char *path = getenv("EXT_PATH");
    const char *query = getenv("EXT_QUERY");

    if (!method) method = "GET";
    if (!path) path = "";
    if (!query) query = "";

    if (!strcmp(path, "/style.css") || !strcmp(path, "/webbg.css")) {
        build_css();
        return 0;
    }
    if (!strcmp(path, "/webbg")) {
        if (!strcmp(method, "POST")) {
            if (strstr(query, "delete=1")) {
                unlink(WEBBG_PNG);
                unlink(WEBBG_JPG);
                fputs("{\"retcode\":0,\"exists\":0}", stdout);
                return 0;
            }
            slurp_body();
            ep_upload();
            return 0;
        }
        ep_status();
        return 0;
    }
    if (!strcmp(path, "/webtheme")) {
        if (!strcmp(method, "POST")) {
            slurp_body();
            ep_theme();
            return 0;
        }
        fputs("{\"retcode\":1,\"msg\":\"POST only\"}", stdout);
        return 0;
    }
    fputs("{\"retcode\":404,\"msg\":\"no such wallpaper endpoint\"}", stdout);
    return 0;
}

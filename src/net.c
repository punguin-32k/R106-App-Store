#define _GNU_SOURCE
#include "net.h"
#include "util.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <signal.h>

#ifndef OTA_TMPDIR
#define OTA_TMPDIR "/tmp"
#endif

#define ERRFILE OTA_TMPDIR "/ota_curl.err"

/* ★ 2026-12-15：日志镜像文件存在时，curl 的 stderr（进度条 + 报错）直接追加
   到 <root>/job.log，页面弹窗能实时看到 curl 自己的输出；没设置时退回临时文件。 */
static void stderr_redir(char *out, size_t cap)
{
    const char *lp = log_file_path();

    if (lp && lp[0]) snprintf(out, cap, "2>>'%s'", lp);
    else snprintf(out, cap, "2>" ERRFILE);
}

static void build_cmd(char *cmd, size_t cap, const char *url, const char *token,
                      const char *hostname, const char *outfile, int quiet)
{
    char hdr[600] = "";
    char redir[640];

    stderr_redir(redir, sizeof(redir));

    if (token && token[0]) {
        snprintf(hdr + strlen(hdr), sizeof(hdr) - strlen(hdr),
                 "-H 'Authorization: Bearer %s' ", token);
    }
    /* 分离式服务器：地址是 IP:端口，但服务端按域名分流时要用 UP_SERVER_NAME */
    if (hostname && hostname[0]) {
        snprintf(hdr + strlen(hdr), sizeof(hdr) - strlen(hdr),
                 "-H 'Host: %s' ", hostname);
    }

    /* ★ 2026-12-15：--connect-timeout / --speed-limit 必须有。
       国内 raw.githubusercontent.com 经常是"连上了但一个字节不动"，
       只给 -m 600 会让安装卡在 0% 长达十分钟才切备用源 —— 用户只看到
       进度条不动。10 秒连不上、或 30 秒内低于 2KB/s 就换源。
       ★ P037：下载不再加 -s，让 curl 把自带的进度条打到日志里（页面能看到）。 */
    if (outfile) {
        snprintf(cmd, cap,
                 "curl -fSLN -m 600 --connect-timeout 10 --speed-limit 2048 --speed-time 30 "
                 "%s -A embedded-ota/1.0 -o '%s' '%s' %s",
                 hdr, outfile, url, redir);
    } else {
        snprintf(cmd, cap,
                 "curl -fsS%s -m 50 --connect-timeout 10 %s -A embedded-ota/1.0 '%s' %s >" OTA_TMPDIR "/ota_get.txt",
                 quiet ? "" : "S", hdr, url, redir);
    }
}

/* 从（可能混着 curl 进度条 \r 的）日志尾巴里挑出最后一条 curl 报错行 */
static void last_curl_error(const char *path, char *out, int cap)
{
    FILE *f;
    long sz;
    char buf[4096];
    int rd, i;
    char *p;

    out[0] = 0;
    f = fopen(path, "rb");
    if (!f) return;
    fseek(f, 0, SEEK_END);
    sz = ftell(f);
    if (sz > (long)sizeof(buf) - 1) fseek(f, sz - (long)sizeof(buf) + 1, SEEK_SET);
    else fseek(f, 0, SEEK_SET);
    rd = (int)fread(buf, 1, sizeof(buf) - 1, f);
    fclose(f);
    if (rd <= 0) return;
    buf[rd] = 0;
    for (i = 0; i < rd; i++) if (buf[i] == '\r') buf[i] = '\n';
    p = buf;
    while (p && *p) {
        char *e = strchr(p, '\n');
        if (e) *e = 0;
        {
            char *s = p;
            while (*s == ' ' || *s == '\t') s++;
            if (strstr(s, "curl: (")) snprintf(out, cap, "%s", s);
        }
        p = e ? e + 1 : NULL;
    }
}

void net_last_error(char *out, int cap)
{
    const char *lp = log_file_path();
    char *b;

    out[0] = 0;
    if (lp && lp[0]) last_curl_error(lp, out, cap);
    if (!out[0]) {
        b = slurp(ERRFILE, NULL);
        if (b) {
            snprintf(out, cap, "%s", b);
            free(b);
        }
    }
    out[strcspn(out, "\r\n")] = 0;
}

char *net_get_text(const char *url, const char *token, const char *hostname)
{
    char cmd[2048];
    char *txt;

    build_cmd(cmd, sizeof(cmd), url, token, hostname, NULL, 0);
    if (system(cmd) != 0) return NULL;
    txt = slurp(OTA_TMPDIR "/ota_get.txt", NULL);
    return txt;
}

/* ★ 2026-12-15：安装时要给用户看下载进度。
   curl 本身不回调，这里把 system() 换成 fork + 轮询输出文件大小 ——
   和 fota 那边一个做法。回调只报"已下载字节数"，total 由调用方（索引里）给。 */
static void (*g_dl_prog)(long done) = NULL;
static int g_dl_prog_ms = 300;

void net_set_download_progress(void (*cb)(long done), int interval_ms)
{
    g_dl_prog = cb;
    g_dl_prog_ms = interval_ms > 0 ? interval_ms : 300;
}

static int run_with_progress(const char *cmd, const char *outfile)
{
    pid_t pid;
    int st = 0;
    struct stat sb;

    pid = fork();
    if (pid < 0) return system(cmd);
    if (pid == 0) {
        execl("/bin/sh", "sh", "-c", cmd, (char *)NULL);
        _exit(127);
    }
    for (;;) {
        pid_t w = waitpid(pid, &st, WNOHANG);
        if (w == pid) {
            if (WIFEXITED(st) && WEXITSTATUS(st) == 0) return 0;
            if (WIFEXITED(st)) return WEXITSTATUS(st);
            return -1;
        }
        if (w < 0) return -1;
        if (g_dl_prog) {
            long done = 0;
            if (outfile && stat(outfile, &sb) == 0 && sb.st_size > 0) done = (long)sb.st_size;
            g_dl_prog(done);
        }
        usleep((useconds_t)g_dl_prog_ms * 1000);
    }
}

int net_download(const char *url, const char *token, const char *hostname,
                 const char *outfile, const char *sha256, char *err, int errcap)
{
    char cmd[2048];
    struct stat st;
    char hex[65];

    build_cmd(cmd, sizeof(cmd), url, token, hostname, outfile, 0);
    if (run_with_progress(cmd, outfile) != 0) {
        net_last_error(err, errcap);
        if (!err[0]) snprintf(err, errcap, "curl 失败");
        return -1;
    }
    if (stat(outfile, &st) != 0 || st.st_size <= 0) {
        snprintf(err, errcap, "下载的文件为空");
        return -1;
    }
    if (sha256 && sha256[0]) {
        if (sha256_file(outfile, hex) != 0 || strcmp(hex, sha256)) {
            snprintf(err, errcap, "下载内容 sha256 不符");
            unlink(outfile);
            return -1;
        }
    }
    return 0;
}

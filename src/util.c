#define _GNU_SOURCE
#include "util.h"
#include "sha256.h"

#include <stdio.h>
#include <stdlib.h>
#include <stdarg.h>
#include <string.h>
#include <unistd.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <sys/types.h>

static FILE *g_logf = NULL;
static char g_logpath[512];

void log_set_file(const char *path, int trunc)
{
    if (g_logf) { fclose(g_logf); g_logf = NULL; }
    g_logpath[0] = 0;
    if (!path || !path[0]) return;
    snprintf(g_logpath, sizeof(g_logpath), "%s", path);
    g_logf = fopen(path, trunc ? "w" : "a");
    if (!g_logf) { g_logpath[0] = 0; return; }
    /* 别让子进程（curl）继承这个 fd */
    fcntl(fileno(g_logf), F_SETFD, FD_CLOEXEC);
}

const char *log_file_path(void)
{
    return g_logpath;
}

static void log_emit(FILE *out, const char *fmt, va_list ap)
{
    char msg[2048];

    vsnprintf(msg, sizeof(msg), fmt, ap);
    fprintf(out, "[pkg] %s\n", msg);
    fflush(out);
    if (g_logf) {
        fprintf(g_logf, "[pkg] %s\n", msg);
        fflush(g_logf);
    }
}

void logf_(const char *fmt, ...)
{
    va_list ap;
    va_start(ap, fmt);
    log_emit(stdout, fmt, ap);
    va_end(ap);
}

void errf_(const char *fmt, ...)
{
    va_list ap;
    va_start(ap, fmt);
    log_emit(stderr, fmt, ap);
    va_end(ap);
}

static void mkdir_one(const char *p)
{
    mkdir(p, 0755);
}

void mkdir_p(const char *path)
{
    char tmp[1024];
    size_t i, n = strlen(path);

    if (n == 0 || n >= sizeof(tmp)) return;
    memcpy(tmp, path, n + 1);

    for (i = 1; i < n; i++) {
        if (tmp[i] == '/') {
            tmp[i] = 0;
            mkdir_one(tmp);
            tmp[i] = '/';
        }
    }
    if (tmp[n - 1] != '/') mkdir_one(tmp);
}

char *slurp(const char *path, long *len)
{
    FILE *f;
    long n;
    char *b;

    if (len) *len = 0;
    f = fopen(path, "rb");
    if (!f) return NULL;
    if (fseek(f, 0, SEEK_END) != 0) { fclose(f); return NULL; }
    n = ftell(f);
    if (n < 0 || n > (64L << 20)) { fclose(f); return NULL; }
    rewind(f);
    b = malloc((size_t)n + 1);
    if (!b) { fclose(f); return NULL; }
    if (n > 0 && fread(b, 1, (size_t)n, f) != (size_t)n) {
        free(b);
        fclose(f);
        return NULL;
    }
    b[n] = 0;
    fclose(f);
    if (len) *len = n;
    return b;
}

int write_file_atomic(const char *path, const char *data, long len)
{
    char tmp[1024];
    int fd;
    long off = 0;

    snprintf(tmp, sizeof(tmp), "%s.tmp", path);
    fd = open(tmp, O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (fd < 0) return -1;
    while (off < len) {
        ssize_t w = write(fd, data + off, (size_t)(len - off));
        if (w <= 0) { close(fd); unlink(tmp); return -1; }
        off += w;
    }
    close(fd);
    if (rename(tmp, path) != 0) { unlink(tmp); return -1; }
    sync();
    return 0;
}

void dir_of(const char *path, char *out, size_t cap)
{
    const char *s = strrchr(path, '/');

    if (!s) { snprintf(out, cap, "./"); return; }
    {
        size_t n = (size_t)(s - path) + 1;
        if (n >= cap) n = cap - 1;
        memcpy(out, path, n);
        out[n] = 0;
    }
}

int file_exists(const char *path)
{
    return access(path, F_OK) == 0;
}

int sha256_file(const char *path, char out[65])
{
    int fd = open(path, O_RDONLY);
    unsigned char buf[65536], dg[32];
    sha256_ctx c;
    ssize_t r;
    int i;

    if (fd < 0) { out[0] = 0; return -1; }
    sha256_init(&c);
    while ((r = read(fd, buf, sizeof(buf))) > 0) sha256_update(&c, buf, (size_t)r);
    close(fd);
    if (r < 0) { out[0] = 0; return -1; }
    sha256_final(&c, dg);
    for (i = 0; i < 32; i++) sprintf(out + i * 2, "%02x", dg[i]);
    out[64] = 0;
    return 0;
}

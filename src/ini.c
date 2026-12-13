#define _GNU_SOURCE
#include "ini.h"
#include "util.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

static char *trim(char *s)
{
    char *e;

    while (*s && isspace((unsigned char)*s)) s++;
    e = s + strlen(s);
    while (e > s && isspace((unsigned char)e[-1])) *--e = 0;
    return s;
}

static int push(ini_t *ini, char *key, char *val)
{
    if (ini->n == ini->cap) {
        int nc = ini->cap ? ini->cap * 2 : 16;
        ini_kv *p = realloc(ini->kv, (size_t)nc * sizeof *p);
        if (!p) return -1;
        ini->kv = p;
        ini->cap = nc;
    }
    ini->kv[ini->n].key = key;
    ini->kv[ini->n].val = val;
    ini->n++;
    return 0;
}

int ini_load(ini_t *ini, const char *path)
{
    char *txt, *p, *nl;

    ini->kv = NULL;
    ini->n = 0;
    ini->cap = 0;

    txt = slurp(path, NULL);
    if (!txt) return 0;                 /* 没有配置文件 = 空配置 */

    p = txt;
    while (p && *p) {
        char *line, *eq;

        nl = strchr(p, '\n');
        if (nl) *nl = 0;
        line = trim(p);

        if (*line && *line != '#' && *line != ';' && *line != '[') {
            eq = strchr(line, '=');
            if (eq) {
                *eq = 0;
                if (push(ini, strdup(trim(line)), strdup(trim(eq + 1))) != 0) {
                    free(txt);
                    ini_free(ini);
                    return -1;
                }
            }
        }
        p = nl ? nl + 1 : NULL;
    }
    free(txt);
    return 0;
}

void ini_free(ini_t *ini)
{
    int i;

    for (i = 0; i < ini->n; i++) {
        free(ini->kv[i].key);
        free(ini->kv[i].val);
    }
    free(ini->kv);
    ini->kv = NULL;
    ini->n = ini->cap = 0;
}

const char *ini_get(ini_t *ini, const char *key, const char *def)
{
    int i;

    for (i = 0; i < ini->n; i++) {
        if (!strcmp(ini->kv[i].key, key)) return ini->kv[i].val;
    }
    return def;
}

/* 就地改写：保留注释与其它键的顺序，只动目标行 */
int ini_set(const char *path, const char *key, const char *val)
{
    char *txt = slurp(path, NULL);
    char *out;
    size_t cap, n = 0;
    int hit = 0;
    char *p, *nl;
    size_t klen = strlen(key);

    cap = (txt ? strlen(txt) : 0) + klen + strlen(val) + 64;
    out = malloc(cap);
    if (!out) { free(txt); return -1; }

    if (txt) {
        p = txt;
        while (p && *p) {
            char *line_start = p;
            nl = strchr(p, '\n');
            if (nl) *nl = 0;
            if (!hit && !strncmp(trim(line_start), key, klen) &&
                trim(line_start)[klen] == '=') {
                n += (size_t)snprintf(out + n, cap - n, "%s=%s\n", key, val);
                hit = 1;
            } else {
                n += (size_t)snprintf(out + n, cap - n, "%s\n", line_start);
            }
            if (n + klen + strlen(val) + 64 > cap) {
                /* 极少数情况容量不够：直接扩一倍 */
                char *nn = realloc(out, cap * 2);
                if (!nn) { free(out); free(txt); return -1; }
                out = nn;
                cap *= 2;
            }
            p = nl ? nl + 1 : NULL;
        }
    }
    if (!hit) {
        if (!txt) n += (size_t)snprintf(out + n, cap - n, "[ota]\n");
        n += (size_t)snprintf(out + n, cap - n, "%s=%s\n", key, val);
    }
    free(txt);

    {
        int rc = write_file_atomic(path, out, (long)n);
        free(out);
        return rc;
    }
}

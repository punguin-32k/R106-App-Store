#include "json.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

static const char *jp;      /* 解析游标 */

static void jskip(void)
{
    while (*jp && (unsigned char)*jp <= ' ') jp++;
}

static jval *jnew(jtype_t t)
{
    jval *v = calloc(1, sizeof *v);
    if (v) v->t = t;
    return v;
}

void json_free(jval *v)
{
    while (v) {
        jval *nx = v->next;
        json_free(v->child);
        free(v->key);
        free(v->s);
        free(v);
        v = nx;
    }
}

static char *jstr(void)
{
    size_t cap = 32, n = 0;
    char *out;

    if (*jp != '"') return NULL;
    jp++;
    out = malloc(cap);
    if (!out) return NULL;

    while (*jp && *jp != '"') {
        unsigned char c = (unsigned char)*jp++;
        if (c == '\\') {
            char e = *jp++;
            switch (e) {
            case 'n': c = '\n'; break;
            case 't': c = '\t'; break;
            case 'r': c = '\r'; break;
            case 'b': c = '\b'; break;
            case 'f': c = '\f'; break;
            case 'u': {          /* \uXXXX 只保留低字节：路径/版本号都是 ASCII */
                int i, v = 0;
                for (i = 0; i < 4 && isxdigit((unsigned char)*jp); i++) {
                    char h = *jp++;
                    v = v * 16 + (isdigit((unsigned char)h) ? h - '0'
                                                           : (tolower((unsigned char)h) - 'a' + 10));
                }
                c = (unsigned char)(v & 0xFF);
                break;
            }
            default: c = (unsigned char)e; break;
            }
        }
        if (n + 2 > cap) {
            char *p = realloc(out, cap * 2);
            if (!p) { free(out); return NULL; }
            out = p;
            cap *= 2;
        }
        out[n++] = (char)c;
    }
    if (*jp == '"') jp++;
    out[n] = 0;
    return out;
}

static jval *jparse(void);

static jval *jparse_arr(void)
{
    jval *head = NULL, **tail = &head, *arr;

    jp++;                        /* [ */
    jskip();
    if (*jp == ']') { jp++; return jnew(J_ARR); }

    for (;;) {
        jval *v = jparse();
        if (!v) { json_free(head); return NULL; }
        *tail = v;
        tail = &v->next;
        jskip();
        if (*jp == ',') { jp++; jskip(); continue; }
        if (*jp == ']') { jp++; break; }
        json_free(head);
        return NULL;
    }
    arr = jnew(J_ARR);
    if (!arr) { json_free(head); return NULL; }
    arr->child = head;
    return arr;
}

static jval *jparse_obj(void)
{
    jval *head = NULL, **tail = &head, *obj;

    jp++;                        /* { */
    jskip();
    if (*jp == '}') { jp++; return jnew(J_OBJ); }

    for (;;) {
        char *k;
        jval *v;

        jskip();
        k = jstr();
        if (!k) { json_free(head); return NULL; }
        jskip();
        if (*jp != ':') { free(k); json_free(head); return NULL; }
        jp++;
        v = jparse();
        if (!v) { free(k); json_free(head); return NULL; }
        v->key = k;
        *tail = v;
        tail = &v->next;
        jskip();
        if (*jp == ',') { jp++; continue; }
        if (*jp == '}') { jp++; break; }
        json_free(head);
        return NULL;
    }
    obj = jnew(J_OBJ);
    if (!obj) { json_free(head); return NULL; }
    obj->child = head;
    return obj;
}

static jval *jparse(void)
{
    jskip();
    if (*jp == '{') return jparse_obj();
    if (*jp == '[') return jparse_arr();
    if (*jp == '"') {
        jval *v = jnew(J_STR);
        if (!v) return NULL;
        v->s = jstr();
        if (!v->s) { free(v); return NULL; }
        return v;
    }
    if (!strncmp(jp, "true", 4)) {
        jval *v = jnew(J_BOOL);
        jp += 4;
        if (v) v->b = 1;
        return v;
    }
    if (!strncmp(jp, "false", 5)) {
        jval *v = jnew(J_BOOL);
        jp += 5;
       return v;
    }
    if (!strncmp(jp, "null", 4)) { jp += 4; return jnew(J_NULL); }
    if (*jp == '-' || isdigit((unsigned char)*jp)) {
        jval *v = jnew(J_NUM);
        char *end = NULL;
        if (!v) return NULL;
        v->n = strtod(jp, &end);
        jp = end ? end : jp;
        return v;
    }
    return NULL;
}

jval *json_parse(const char *text)
{
    jp = text;
    return jparse();
}

jval *json_get(jval *obj, const char *key)
{
    jval *c;

    if (!obj || obj->t != J_OBJ) return NULL;
    for (c = obj->child; c; c = c->next) {
        if (c->key && !strcmp(c->key, key)) return c;
    }
    return NULL;
}

const char *json_str(jval *obj, const char *key, const char *def)
{
    jval *v = json_get(obj, key);
    return (v && v->t == J_STR) ? v->s : def;
}

double json_num(jval *obj, const char *key, double def)
{
    jval *v = json_get(obj, key);
    return (v && v->t == J_NUM) ? v->n : def;
}

int json_bool(jval *obj, const char *key, int def)
{
    jval *v = json_get(obj, key);
    return (v && v->t == J_BOOL) ? v->b : def;
}

/* json.h -- 极简 JSON 解析（只做这个项目需要的部分）
 *
 * 支持对象/数组/字符串/数字/true/false/null，不支持流式与增量。
 * 解析结果是 malloc 出来的树，用 json_free() 释放。
 */
#ifndef OTA_JSON_H
#define OTA_JSON_H

typedef enum { J_NULL, J_BOOL, J_NUM, J_STR, J_ARR, J_OBJ } jtype_t;

typedef struct jval {
    jtype_t t;
    char   *key;            /* 作为对象成员时的键名 */
    char   *s;              /* 字符串值 */
    double  n;              /* 数字值 */
    int     b;              /* 布尔值 */
    struct jval *child;     /* 数组/对象的第一个子节点 */
    struct jval *next;      /* 同级下一个 */
} jval;

jval *json_parse(const char *text);
void  json_free(jval *v);

/* 按 key 取对象成员（不是对象或没有则返回 NULL） */
jval *json_get(jval *obj, const char *key);

/* 取字符串；缺失或类型不对返回 def */
const char *json_str(jval *obj, const char *key, const char *def);

/* 取数字；缺失返回 def */
double json_num(jval *obj, const char *key, double def);

/* 取布尔；缺失返回 def */
int json_bool(jval *obj, const char *key, int def);

#endif

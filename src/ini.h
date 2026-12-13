/* ini.h -- 极简 .ini 配置（key=value，忽略 section 行，够用就好）
 *
 * 配置文件示例：
 *     [ota]
 *     server_url = https://raw.githubusercontent.com/user/repo/main/Upgrade_Example
 *     asset_prefix = firmware-
 *     token =
 *     work_dir = /tmp/ota
 *     model =
 */
#ifndef OTA_INI_H
#define OTA_INI_H

typedef struct {
    char *key;
    char *val;
} ini_kv;

typedef struct {
    ini_kv *kv;
    int     n;
    int     cap;
} ini_t;

/* 载入；文件不存在也算成功（空配置）。返回 0 成功 */
int ini_load(ini_t *ini, const char *path);
void ini_free(ini_t *ini);

/* 取值；缺失返回 def */
const char *ini_get(ini_t *ini, const char *key, const char *def);

/* 就地改一个键：已有的行替换，没有就追加。写回是原子替换。 */
int ini_set(const char *path, const char *key, const char *val);

#endif

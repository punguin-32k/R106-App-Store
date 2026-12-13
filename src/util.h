/* util.h -- 通用小工具：日志、路径、文件读取、哈希 */
#ifndef OTA_UTIL_H
#define OTA_UTIL_H

#include <stddef.h>

/* 日志统一带 "[fota] " 前缀，方便从 syslog / 串口里 grep */
void logf_(const char *fmt, ...);
#define LOG(...) logf_(__VA_ARGS__)
#define ERR(...) errf_(__VA_ARGS__)
void errf_(const char *fmt, ...);

/* 递归建目录（path 可以是文件路径，只建它的父目录也行） */
void mkdir_p(const char *path);

/* 读整个文件，返回 malloc 的字符串（调用方 free）；失败返回 NULL */
char *slurp(const char *path, long *len);

/* 写文件（原子：先写 .tmp 再 rename），成功返回 0 */
int write_file_atomic(const char *path, const char *data, long len);

/* 取目录部分（含结尾 /），如 /a/b/c.ini → /a/b/ */
void dir_of(const char *path, char *out, size_t cap);

/* 文件是否存在 */
int file_exists(const char *path);

/* 文件 SHA-256，输出 64 位小写 hex（需 65 字节），成功返回 0 */
int sha256_file(const char *path, char out[65]);

#endif

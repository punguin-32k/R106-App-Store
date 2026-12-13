/* sha256.h -- 自带 SHA-256（不依赖 openssl/libcrypto，静态链接 */
#ifndef SZ_SHA256_H
#define SZ_SHA256_H

#include <stddef.h>
#include <stdint.h>

typedef struct {
    uint32_t h[8];
    uint64_t len;        /* 已处理字节数 */
    unsigned char buf[64];
    size_t idx;
} sha256_ctx;

void sha256_init(sha256_ctx *c);
void sha256_update(sha256_ctx *c, const void *data, size_t n);
void sha256_final(sha256_ctx *c, unsigned char out[32]);
void sha256(const void *data, size_t n, unsigned char out[32]);
/* 输出 64 位小写 hex（需 65 字节缓冲） */
void sha256_hex(const void *data, size_t n, char out[65]);

#endif

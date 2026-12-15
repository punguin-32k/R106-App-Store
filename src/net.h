/* net.h -- 网络访问（统一走系统 curl）
 *
 * 为什么不链 TLS：这个项目要能在一个文件里编出来给各种设备用，
 * 链接 OpenSSL/mbedTLS 会把构建门槛抬很高。设备上有 curl 就够了。
 */
#ifndef OTA_NET_H
#define OTA_NET_H

/* hostname 非空时作为 HTTP Host 头（虚拟主机 / 按域名分流），可为 NULL */
char *net_get_text(const char *url, const char *token, const char *hostname);

/* 下载到文件。成功返回 0。
 * 若 sha256 非空，下载后会校验；不符则删除文件并返回 -1。 */
int net_download(const char *url, const char *token, const char *hostname,
                 const char *outfile, const char *sha256, char *err, int errcap);

/* 取最近一次 curl 的 stderr，便于报错 */
void net_last_error(char *out, int cap);

/* ★ 2026-12-15：下载进度回调。cb(done) 每 interval_ms 一次，done=目标文件当前大小。
   传 NULL 关闭。net_download 下载期间有效。 */
void net_set_download_progress(void (*cb)(long done), int interval_ms);

#endif

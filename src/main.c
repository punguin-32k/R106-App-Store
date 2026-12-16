/* ============================================================================
 *  r106-pkg —— R106 应用商店客户端（后端）
 *
 *  和 fota 同一个路子：单文件静态 ELF，只依赖系统 curl / unzip / sh。
 *  索引和安装包都放在源码仓库里（raw + jsDelivr 兜底），不额外要服务器。
 *
 *  索引：{repo}/store/index.json           列表（只含摘要）
 *        {repo}/store/packages/<id>.json   单包详情（含全部版本）
 *  包：  {repo}/{path}                       path 由索引给出，如 packages/netacc/netacc-1.0.0.zip
 *
 *  用法：
 *      r106-pkg update                    刷新索引
 *      r106-pkg list [--all]              列出可装包
 *      r106-pkg search <关键字>
 *      r106-pkg info <id>                 看版本
 *      r106-pkg install <id>[@ver]        安装（默认最新）
 *      r106-pkg remove <id>               卸载
 *      r106-pkg upgrade <id> | --all      升级
 *      r106-pkg installed                 已安装
 *      r106-pkg status                    给网页用的 JSON
 * ==========================================================================*/

#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <dirent.h>
#include <errno.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <time.h>

#include "net.h"
#include "json.h"
#include "util.h"
#include "ini.h"

#define VERSION "1.0.0"
#define CONF_PATH "/mnt/data/meig/etc/svc/pkgstore.ini"
#define DEF_REPO "https://raw.githubusercontent.com/punguin-32k/R106-App-Store/main"
#define DEF_BAK  "https://cdn.jsdelivr.net/gh/punguin-32k/R106-App-Store@main"
#define DEF_ROOT "/mnt/data/pkgstore"
#define DEF_ARCH "aarch64"

#define MAXP 96          /* 一次最多处理多少个包 */
#define PATHL 512

typedef struct {
    char repo[512];
    char backup[512];
    char root[256];
    char arch[32];
    char token[256];
    char dest[256];       /* 安装目标前缀，默认 "/"。测试时可指到临时目录 */
} cfg_t;

static cfg_t C;

/* ★ 2026-12-15：最近一次成功取到元数据的源（主 / 备）。
   原来 fetch_file() 和 install.sh 的 PKG_REPO 永远先给主站：
   主站超时、索引/详情已从备用源拿到，下载 zip 却又绕回主站（实测卡 10s
   超时 + 2.7KB/s）。现在记下实际用了哪个源，后面的包体和安装脚本补下
   组件都优先走同一个源，失败再换另一个。 */
static char g_src[512];

/* ------------------------------------------------------------------ 小工具 */

static void join(char *out, size_t cap, const char *a, const char *b)
{
    if (!a || !a[0]) { snprintf(out, cap, "%s", b ? b : ""); return; }
    if (!b || !b[0]) { snprintf(out, cap, "%s", a); return; }
    if (a[strlen(a) - 1] == '/') snprintf(out, cap, "%s%s", a, b);
    else                         snprintf(out, cap, "%s/%s", a, b);
}

/* 按"上次成功的源优先"给出候选源（去重，最多 2 个），返回个数 */
static int src_bases(const char **out, int max)
{
    int n = 0;

    if (g_src[0] && C.backup[0] && !strcmp(g_src, C.backup)) {
        if (n < max) out[n++] = C.backup;
        if (n < max && C.repo[0] && strcmp(C.repo, C.backup)) out[n++] = C.repo;
    } else {
        if (n < max && C.repo[0]) out[n++] = C.repo;
        if (n < max && C.backup[0] && strcmp(C.backup, C.repo)) out[n++] = C.backup;
    }
    return n;
}

/* 给 install.sh / uninstall.sh 的 PKG_REPO / PKG_REPO_BACKUP：
   上次成功的源放 PKG_REPO（脚本里就是先试它），另一个放 BACKUP */
static void hook_repos(const char **first, const char **second)
{
    if (g_src[0] && C.backup[0] && !strcmp(g_src, C.backup)) {
        *first = C.backup;
        *second = C.repo;
    } else {
        *first = C.repo;
        *second = C.backup;
    }
    if (*first && *second && !strcmp(*first, *second)) *second = "";
}

/* JSON 里的 path 正常是相对路径（packages/netacc/netacc-1.2.0.zip）。
   如果某个源返回了写死的绝对地址（例如 https://raw.githubusercontent.com/
   .../packages/...），把命中的主/备源前缀剥掉改回相对路径，后面仍按
   "上次成功的源优先"拼装；不属于主/备源的绝对地址则原样返回。 */
static const char *rel_path(const char *rel, char *buf, size_t cap)
{
    const char *bases[2];
    int n, i;

    if (!rel || (strncmp(rel, "http://", 7) && strncmp(rel, "https://", 8))) return rel ? rel : "";
    n = src_bases(bases, 2);
    for (i = 0; i < n; i++) {
        size_t l = strlen(bases[i]);
        if (!strncmp(rel, bases[i], l) && rel[l] == '/') {
            snprintf(buf, cap, "%s", rel + l + 1);
            return buf;
        }
    }
    return rel;
}

/* ------------------------------------------------------------------ 任务进度
 * ★ 2026-12-15：安装过程要给页面看进度，也为了刷新页面后能"接着看"。
 *   每个 package 操作往 <root>/job 写一份 key=value，进程活着就一直更新；
 *   网页读它拿到 id/ver/phase/done/total/pct，ctl 用 pid 判断还在不在跑。
 *
 *   phase: download → verify → extract → install(n/N) → script → done | fail
 */
static char g_job_id[64], g_job_ver[64];
static long g_job_total;

static void job_write(const char *phase, long done, long total, const char *msg)
{
    char p[PATHL], buf[640];
    if (!C.root[0]) return;
    snprintf(p, sizeof(p), "%s/job", C.root);
    snprintf(buf, sizeof(buf),
             "id=%s\nver=%s\nphase=%s\ndone=%ld\ntotal=%ld\npid=%d\nts=%ld\nmsg=%s\n",
             g_job_id, g_job_ver, phase ? phase : "", done, total,
             (int)getpid(), (long)time(NULL), msg ? msg : "");
    write_file_atomic(p, buf, (long)strlen(buf));
}

static void job_dl_progress(long done)
{
    job_write("download", done, g_job_total, "");
}

/* 递归建目录（mkdir_p 在 util.c 里只有一级，这里补全路径） */
static void mkdirs(const char *path)
{
    char tmp[PATHL];
    size_t i, n;
    snprintf(tmp, sizeof(tmp), "%s", path);
    n = strlen(tmp);
    for (i = 1; i < n; i++) {
        if (tmp[i] == '/') {
            tmp[i] = 0;
            mkdir(tmp, 0777);
            tmp[i] = '/';
        }
    }
    mkdir(tmp, 0777);
}

/* 复制单个文件，可指定 mode */
static int copy_file(const char *src, const char *dst, mode_t mode)
{
    FILE *f = fopen(src, "rb"), *g;
    char buf[65536];
    size_t n;
    char dir[PATHL];

    if (!f) return -1;
    dir_of(dst, dir, sizeof(dir));
    mkdirs(dir);
    g = fopen(dst, "wb");
    if (!g) { fclose(f); return -1; }
    while ((n = fread(buf, 1, sizeof(buf), f)) > 0) {
        if (fwrite(buf, 1, n, g) != n) { fclose(f); fclose(g); return -1; }
    }
    fclose(f);
    fclose(g);
    if (mode) chmod(dst, mode);
    return 0;
}

/* 递归复制目录 */
static int copy_tree(const char *src, const char *dst)
{
    DIR *d = opendir(src);
    struct dirent *de;
    struct stat st;
    char sp[PATHL], dp[PATHL];

    if (!d) return -1;
    mkdirs(dst);
    while ((de = readdir(d)) != NULL) {
        if (!strcmp(de->d_name, ".") || !strcmp(de->d_name, "..")) continue;
        join(sp, sizeof(sp), src, de->d_name);
        join(dp, sizeof(dp), dst, de->d_name);
        if (lstat(sp, &st) != 0) continue;
        if (S_ISDIR(st.st_mode)) {
            if (copy_tree(sp, dp) != 0) { closedir(d); return -1; }
        } else if (S_ISLNK(st.st_mode)) {
            char tgt[PATHL];
            ssize_t r = readlink(sp, tgt, sizeof(tgt) - 1);
            if (r > 0) { tgt[r] = 0; unlink(dp); if (symlink(tgt, dp) != 0) { /* 忽略 */ } }
        } else {
            if (copy_file(sp, dp, st.st_mode & 07777) != 0) { closedir(d); return -1; }
        }
    }
    closedir(d);
    return 0;
}

/* 删除空目录树（只删空目录，文件由调用方按清单删） */
static void rmdir_tree(const char *path)
{
    DIR *d = opendir(path);
    struct dirent *de;
    struct stat st;
    char p[PATHL];
    if (!d) return;
    while ((de = readdir(d)) != NULL) {
        if (!strcmp(de->d_name, ".") || !strcmp(de->d_name, "..")) continue;
        join(p, sizeof(p), path, de->d_name);
        if (lstat(p, &st) == 0 && S_ISDIR(st.st_mode)) rmdir_tree(p);
    }
    closedir(d);
    rmdir(path);
}

/* 粗略的版本比较（与 SPEC §5 一致：数字段按数值，其它按字符串，短的小） */
static int ver_cmp(const char *a, const char *b)
{
    char ba[128], bb[128];
    char *pa, *pb;

    snprintf(ba, sizeof(ba), "%s", a ? a : "");
    snprintf(bb, sizeof(bb), "%s", b ? b : "");
    pa = ba; pb = bb;
    while (1) {
        char *ea, *eb;
        long na, nb;
        int adig, bdig;

        if (!*pa && !*pb) return 0;
        if (!*pa) return -1;
        if (!*pb) return 1;

        ea = strpbrk(pa, ".-");
        eb = strpbrk(pb, ".-");
        if (ea) *ea = 0;
        if (eb) *eb = 0;

        adig = (*pa >= '0' && *pa <= '9');
        bdig = (*pb >= '0' && *pb <= '9');
        if (adig && bdig) {
            na = strtol(pa, NULL, 10);
            nb = strtol(pb, NULL, 10);
            if (na != nb) return na < nb ? -1 : 1;
        } else {
            int r = strcmp(pa, pb);
            if (r) return r < 0 ? -1 : 1;
        }
        pa = ea ? ea + 1 : pa + strlen(pa);
        pb = eb ? eb + 1 : pb + strlen(pb);
    }
}

/* ------------------------------------------------------------------ 配置 */

static void load_cfg(void)
{
    ini_t ini;
    const char *v;
    const char *conf = getenv("PKGSTORE_CONF");

    if (!conf || !conf[0]) conf = CONF_PATH;
    memset(&C, 0, sizeof(C));
    ini_load(&ini, conf);
    snprintf(C.repo, sizeof(C.repo), "%s", ini_get(&ini, "repo_url", DEF_REPO));
    snprintf(C.backup, sizeof(C.backup), "%s", ini_get(&ini, "backup_url", DEF_BAK));
    snprintf(C.root, sizeof(C.root), "%s", ini_get(&ini, "root", DEF_ROOT));
    snprintf(C.arch, sizeof(C.arch), "%s", ini_get(&ini, "arch", DEF_ARCH));
    snprintf(C.token, sizeof(C.token), "%s", ini_get(&ini, "token", ""));
    snprintf(C.dest, sizeof(C.dest), "%s", ini_get(&ini, "dest", "/"));
    ini_free(&ini);

    /* 去掉尾部斜杠，拼接时统一 */
    v = C.repo + strlen(C.repo);
    while (v > C.repo && v[-1] == '/') ((char *)v)[-1] = 0, v--;
    v = C.backup + strlen(C.backup);
    while (v > C.backup && v[-1] == '/') ((char *)v)[-1] = 0, v--;
    v = C.root + strlen(C.root);
    while (v > C.root && v[-1] == '/') ((char *)v)[-1] = 0, v--;
    if (C.dest[0] && C.dest[strlen(C.dest) - 1] == '/' && strlen(C.dest) > 1)
        C.dest[strlen(C.dest) - 1] = 0;

    mkdirs(C.root);
}

static void state_path(char *out, size_t cap)
{
    join(out, cap, C.root, "installed.json");
}

static void cache_dir(char *out, size_t cap)
{
    join(out, cap, C.root, "cache");
}

/* ------------------------------------------------------------------ 取远端 */

/* 取元数据：按上次成功的源优先，失败自动换另一个；成功返回 malloc 的文本 */
static char *fetch(const char *rel)
{
    const char *bases[2];
    char url[1024], err[256] = "";
    char *t;
    int n = src_bases(bases, 2), i;

    for (i = 0; i < n; i++) {
        int is_bak = (bases[i] == C.backup);
        join(url, sizeof(url), bases[i], rel);
        if (i == 0) LOG("取 %s", url);
        else        LOG("改用%s：%s", is_bak ? "备用" : "主站", url);
        t = net_get_text(url, C.token[0] ? C.token : NULL, NULL);
        if (t) {
            snprintf(g_src, sizeof(g_src), "%s", bases[i]);
            return t;
        }
        net_last_error(err, sizeof(err));
        ERR("%s%s：%s", is_bak ? "备用" : "主站", (n > 1 && i + 1 == n) ? "也失败" : "失败",
            err[0] ? err : "无响应");
    }
    return NULL;
}

/* 下载包体到 outfile，成功返回 0。
   ★ 元数据从备用源拿的，这里也必须先试备用源（以前固定先主站，绕一圈又回主站）。 */
static int fetch_file(const char *rel0, const char *sha, const char *outfile)
{
    const char *bases[2];
    char relbuf[PATHL], url[1024], err[256] = "";
    const char *rel = rel_path(rel0, relbuf, sizeof(relbuf));
    int n, i;

    /* 非主/备源的外部绝对地址：直接下载，不拼源 */
    if (!strncmp(rel, "http://", 7) || !strncmp(rel, "https://", 8)) {
        int rc;
        LOG("下载 %s", rel);
        rc = net_download(rel, C.token[0] ? C.token : NULL, NULL, outfile, sha, err, sizeof(err));
        if (rc == 0) return 0;
        ERR("下载失败：%s", err[0] ? err : "未知");
        return -1;
    }

    n = src_bases(bases, 2);
    for (i = 0; i < n; i++) {
        int is_bak = (bases[i] == C.backup);
        int rc;
        join(url, sizeof(url), bases[i], rel);
        if (i == 0) LOG("下载 %s", url);
        else        LOG("改用%s下载：%s", is_bak ? "备用" : "主站", url);
        rc = net_download(url, C.token[0] ? C.token : NULL, NULL, outfile, sha, err, sizeof(err));
        if (rc == 0) {
            snprintf(g_src, sizeof(g_src), "%s", bases[i]);
            return 0;
        }
        ERR("%s%s：%s", is_bak ? "备用下载" : "主站下载", (n > 1 && i + 1 == n) ? "也失败" : "失败",
            err[0] ? err : "未知");
    }
    return -1;
}

/* ------------------------------------------------------------------ 索引 */

static char *load_index(int use_cache, int *fresh)
{
    char p[PATHL], dir[PATHL];
    char *t;

    if (fresh) *fresh = 0;
    cache_dir(dir, sizeof(dir));
    join(p, sizeof(p), dir, "index.json");

    if (!use_cache) {
        t = fetch("store/index.json");
        if (t) {
            mkdirs(dir);
            write_file_atomic(p, t, (long)strlen(t));
            if (fresh) *fresh = 1;
            return t;
        }
        ERR("刷新索引失败，尝试用缓存");
    }
    t = slurp(p, NULL);
    if (!t) ERR("本地没有索引缓存，先跑一次 `r106-pkg update`");
    return t;
}

static jval *pkg_array(jval *root)
{
    jval *a = json_get(root, "packages");
    return (a && a->t == J_ARR) ? a->child : NULL;
}

/* 拉单包详情（带缓存） */
static jval *load_detail(const char *id, int use_cache)
{
    char rel[PATHL], p[PATHL], dir[PATHL];
    char *t = NULL;
    jval *v = NULL;

    snprintf(rel, sizeof(rel), "store/packages/%s.json", id);
    cache_dir(dir, sizeof(dir));
    join(p, sizeof(p), dir, "detail.json");

    if (use_cache) t = slurp(p, NULL);
    if (!t) {
        t = fetch(rel);
        if (t) { mkdirs(dir); write_file_atomic(p, t, (long)strlen(t)); }
    }
    if (!t) return NULL;
    v = json_parse(t);
    free(t);
    return v;
}

/* ------------------------------------------------------------------ 已安装 */

static jval *load_state(void)
{
    char p[PATHL];
    char *t;
    jval *v;

    state_path(p, sizeof(p));
    t = slurp(p, NULL);
    if (!t) return json_parse("{\"schema\":1,\"installed\":{}}");
    v = json_parse(t);
    free(t);
    if (!v) v = json_parse("{\"schema\":1,\"installed\":{}}");
    return v;
}

static jval *state_entry(jval *st, const char *id)
{
    jval *inst = json_get(st, "installed");
    if (!inst || inst->t != J_OBJ) return NULL;
    return json_get(inst, id);
}

/* ------------------------------------------------------------------ 包内清单 */

/* 从 manifest.json 里取字段；失败返回 NULL */
static jval *read_manifest(const char *stage, char *err, int cap)
{
    char p[PATHL];
    char *t;
    jval *m;

    join(p, sizeof(p), stage, "manifest.json");
    t = slurp(p, NULL);
    if (!t) { snprintf(err, cap, "包里没有 manifest.json"); return NULL; }
    m = json_parse(t);
    free(t);
    if (!m) { snprintf(err, cap, "manifest.json 不是合法 JSON"); return NULL; }
    return m;
}

/* 动态字符串表：收集 payload 里的文件清单 */
typedef struct { char **v; int n, cap; } strlist;

static void sl_add(strlist *l, const char *s)
{
    if (l->n == l->cap) {
        l->cap = l->cap ? l->cap * 2 : 32;
        l->v = realloc(l->v, sizeof(char *) * l->cap);
    }
    l->v[l->n++] = strdup(s);
}

static void sl_free(strlist *l)
{
    int i;
    for (i = 0; i < l->n; i++) free(l->v[i]);
    free(l->v);
    l->v = NULL; l->n = l->cap = 0;
}

/* 递归收集 payload 下的文件（相对路径） */
static void collect_files(const char *base, const char *sub, strlist *l)
{
    DIR *d;
    struct dirent *de;
    char full[PATHL], rel[PATHL];
    struct stat st;

    join(full, sizeof(full), base, sub);
    d = opendir(full);
    if (!d) return;
    while ((de = readdir(d)) != NULL) {
        if (!strcmp(de->d_name, ".") || !strcmp(de->d_name, "..")) continue;
        if (sub[0]) snprintf(rel, sizeof(rel), "%s/%s", sub, de->d_name);
        else        snprintf(rel, sizeof(rel), "%s", de->d_name);
        join(full, sizeof(full), base, rel);
        if (lstat(full, &st) == 0 && S_ISDIR(st.st_mode)) collect_files(base, rel, l);
        else                                              sl_add(l, rel);
    }
    closedir(d);
}

/* ------------------------------------------------------------------ 命令：list/search/info */

static void print_row(jval *p)
{
    double sz = json_num(p, "total_size", 0);
    if (sz <= 0) sz = json_num(p, "size", 0);
    printf("%-14s %-10s %-8s %9.0f  %s\n",
           json_str(p, "id", "?"), json_str(p, "latest", "-"),
           json_str(p, "category", "-"),
           sz,
           json_str(p, "name", ""));
}

static int cmd_list(int all)
{
    char *t = load_index(1, NULL);
    jval *root, *p;
    jval *st;
    int n = 0;

    if (!t) return 1;
    root = json_parse(t);
    free(t);
    if (!root) { ERR("索引不是合法 JSON"); return 1; }

    st = load_state();
    printf("%-14s %-10s %-8s %9s  %s\n", "ID", "LATEST", "CATEGORY", "SIZE", "NAME");
    printf("--------------------------------------------------------------\n");
    for (p = pkg_array(root); p; p = p->next) {
        const char *id = json_str(p, "id", "");
        jval *e = state_entry(st, id);
        int inst = (e != NULL);
        if (!all && 0) continue;
        print_row(p);
        if (inst) printf("               ^ 已安装 %s\n", json_str(e, "ver", ""));
        n++;
    }
    if (!n) printf("（索引是空的）\n");
    json_free(root);
    json_free(st);
    return 0;
}

static int cmd_search(const char *kw)
{
    char *t = load_index(1, NULL);
    jval *root, *p;
    int n = 0;

    if (!t) return 1;
    root = json_parse(t);
    free(t);
    if (!root) return 1;
    for (p = pkg_array(root); p; p = p->next) {
        char hay[512];
        snprintf(hay, sizeof(hay), "%s %s %s",
                 json_str(p, "id", ""), json_str(p, "name", ""),
                 json_str(p, "summary", ""));
        if (!strcasestr(hay, kw)) continue;
        print_row(p);
        n++;
    }
    if (!n) printf("没有匹配 \"%s\" 的包\n", kw);
    json_free(root);
    return 0;
}

static int cmd_info(const char *id)
{
    jval *d = load_detail(id, 1);
    jval *vs;
    if (!d) { ERR("取不到 %s 的详情", id); return 1; }
    printf("%s  (%s)\n", json_str(d, "name", id), id);
    printf("  summary : %s\n", json_str(d, "summary", ""));
    printf("  category: %s   arch: %s\n",
           json_str(d, "category", "-"), json_str(d, "arch", "-"));
    printf("  latest  : %s\n", json_str(d, "latest", "-"));
    printf("  versions:\n");
    vs = json_get(d, "versions");
    for (jval *v = (vs && vs->t == J_ARR) ? vs->child : NULL; v; v = v->next) {
        {
            double vsz = json_num(v, "total_size", 0);
            if (vsz <= 0) vsz = json_num(v, "size", 0);
            printf("    %-14s %-11s %9.0f  %s\n",
                   json_str(v, "ver", "?"), json_str(v, "date", ""),
                   vsz, json_str(v, "notes", ""));
        }
    }
    json_free(d);
    return 0;
}

/* ------------------------------------------------------------------ 命令：install */

/* 在 versions 数组里找指定版本（ver 为空则取 latest） */
static jval *pick_version(jval *detail, const char *ver)
{
    jval *vs = json_get(detail, "versions");
    const char *want = (ver && ver[0]) ? ver : json_str(detail, "latest", "");
    jval *v;

    if (!vs || vs->t != J_ARR) return NULL;
    for (v = vs->child; v; v = v->next) {
        const char *x = json_str(v, "ver", "");
        if (x && !strcmp(x, want)) return v;
    }
    return NULL;
}

static int do_install(const char *spec, int force, int dry, int depth);

/* 依赖解析：装之前先确保 requires 里的包都装上（最多 8 层，防环） */
static int ensure_deps(jval *detail, const char *ver, int force, int dry, int depth)
{
    (void)force;
    jval *v = pick_version(detail, ver);
    jval *req;
    int rc = 0;

    if (!v || depth > 8) return 0;
    req = json_get(v, "requires");
    if (req && req->t == J_ARR) {
        jval *r;
        for (r = req->child; r; r = r->next) {
            const char *dep = (r->t == J_STR) ? r->s : "";
            char id[64], want[64] = "";
            char *at;
            jval *st, *e;

            if (!dep || !dep[0]) continue;
            snprintf(id, sizeof(id), "%s", dep);
            at = strrchr(id, '@');
            if (at) { *at = 0; snprintf(want, sizeof(want), "%s", at + 1); }

            st = load_state();
            e = state_entry(st, id);
            if (e) {
                const char *cur = json_str(e, "ver", "");
                /* 已装且版本够用就跳过；不够就升级 */
                if (cur[0] && (!want[0] || ver_cmp(cur, want) >= 0)) {
                    json_free(st);
                    continue;
                }
            }
            json_free(st);

            printf("  依赖 %s%s 未安装，先装它\n", id, want[0] ? "@" : "");
            {
                char spec2[96];
                if (want[0]) snprintf(spec2, sizeof(spec2), "%s@%s", id, want);
                else         snprintf(spec2, sizeof(spec2), "%s", id);
                rc = do_install(spec2, 0, dry, depth + 1);
                if (rc != 0) {
                    ERR("依赖 %s 安装失败", id);
                    return rc;
                }
            }
        }
    }
    return 0;
}

/* 安装脚本失败：把已经铺进目标目录的 payload 撤回去
   （原来就有的文件从 backup 还原，新增的文件直接删掉） */
static void rollback_files(strlist *files, const char *backup, const char *dest)
{
    int i;
    for (i = 0; i < files->n; i++) {
        char src[PATHL], dst[PATHL];
        snprintf(dst, sizeof(dst), "%s/%s", dest, files->v[i]);
        snprintf(src, sizeof(src), "%s/%s", backup, files->v[i]);
        if (file_exists(src)) {
            if (copy_file(src, dst, 0) == 0) LOG("回滚 %s", dst);
        } else {
            unlink(dst);
        }
    }
}

static int do_install(const char *spec, int force, int dry, int depth)
{
    char id[64], ver[64] = "", tmp[PATHL];
    char stage[PATHL], zip[PATHL], err[256] = "";
    char backup[PATHL] = "";
    strlist files = {0};
    char *colon;
    jval *d, *v, *st, *man;
    const char *rel, *sha;
    int rc = 1;

    snprintf(id, sizeof(id), "%s", spec);
    colon = strrchr(id, '@');
    if (colon) { *colon = 0; snprintf(ver, sizeof(ver), "%s", colon + 1); }

    if (!id[0]) { ERR("用法：install <id>[@ver]"); return 1; }

    /* ★ 2026-12-15：一进来就打 resolve。
       load_detail() 可能要去网上拉详情（慢网络下十几秒），这期间页面已经
       开始轮询 /action/api/pkg/job 了 —— 要是此刻还没写 job，页面只能看到上一次
       安装留下的 done，会误判"安装完成"把弹窗关掉。
       ★ P037：日志镜像到 <root>/job.log（每次安装清空），页面弹窗实时显示
       —— LOG()/ERR() 和 curl 自己的 stderr（含下载进度条）都写到这里。 */
    snprintf(g_job_id, sizeof(g_job_id), "%s", id);
    snprintf(g_job_ver, sizeof(g_job_ver), "%s", ver);
    g_job_total = 0;
    if (!dry && depth == 0) {
        char jlp[PATHL];
        snprintf(jlp, sizeof(jlp), "%s/job.log", C.root);
        log_set_file(jlp, 1);
    }
    if (!dry) job_write("resolve", 0, 0, "");

    d = load_detail(id, 0);   /* ★ 装的时候强制拉最新详情：缓存里的 sha256 可能已经过期 */
    if (!d) {
        ERR("没有这个包：%s", id);
        if (!dry) job_write("fail", 0, 0, "没有这个包，或拉取索引失败");
        return 1;
    }

    v = pick_version(d, ver);
    if (!v) { ERR("%s 没有版本 %s", id, ver[0] ? ver : json_str(d, "latest", "?")); goto out_d; }

    rel = json_str(v, "path", "");
    sha = json_str(v, "sha256", "");
    if (!rel[0] || !sha[0]) { ERR("索引里缺 path 或 sha256，拒绝安装"); goto out_d; }

    st = load_state();
    {
        jval *e = state_entry(st, id);
        if (e && !force) {
            const char *cur = json_str(e, "ver", "");
            if (cur && !strcmp(cur, json_str(v, "ver", ""))) {
                printf("%s 已经是 %s，无需安装（--force 可强制重装）\n", id, cur);
                json_free(st); goto out_d;
            }
        }
    }

    /* 先按依赖顺序把依赖装上 */
    if (ensure_deps(d, json_str(v, "ver", ""), force, dry, depth) != 0) {
        json_free(st);
        goto out_d;
    }

    printf("安装 %s %s\n", id, json_str(v, "ver", ""));
    printf("  大小 %0.f 字节  sha256 %s…\n", json_num(v, "size", 0), sha);

    if (dry) { printf("  [dry-run] 到此为止\n"); json_free(st); goto out_d; }

    /* 1) 下载并校验 */
    join(tmp, sizeof(tmp), C.root, "tmp");
    mkdirs(tmp);
    snprintf(zip, sizeof(zip), "%s/%s-%s.zip", tmp, id, json_str(v, "ver", ""));
    snprintf(g_job_id, sizeof(g_job_id), "%s", id);
    snprintf(g_job_ver, sizeof(g_job_ver), "%s", json_str(v, "ver", ""));
    g_job_total = (long)json_num(v, "size", 0);
    job_write("download", 0, g_job_total, "");
    net_set_download_progress(job_dl_progress, 300);
    if (fetch_file(rel, sha, zip) != 0) {
        net_set_download_progress(NULL, 0);
        ERR("下载失败");
        job_write("fail", 0, 0, "下载失败");
        json_free(st);
        goto out_d;
    }
    net_set_download_progress(NULL, 0);
    job_write("verify", g_job_total, g_job_total, "");
    printf("  校验通过\n");

    /* 2) 解压 */
    job_write("extract", 0, 0, "");
    snprintf(stage, sizeof(stage), "%s/%s-stage", tmp, id);
    {
        char cmd[PATHL * 3];
        unlink(stage);
        rmdir_tree(stage);
        mkdirs(stage);
        snprintf(cmd, sizeof(cmd), "unzip -o -q '%s' -d '%s' 2>&1", zip, stage);
        if (system(cmd) != 0) { ERR("解压失败（设备上有 unzip 吗？）"); json_free(st); goto out_d; }
    }

    /* 3) 校验 manifest */
    man = read_manifest(stage, err, sizeof(err));
    if (!man) { ERR("%s", err); json_free(st); goto out_d; }
    if (strcmp(json_str(man, "id", ""), id) != 0) {
        ERR("manifest 里的 id（%s）与索引不符", json_str(man, "id", "?"));
        json_free(man); json_free(st); goto out_d;
    }
    {
        const char *march = json_str(man, "arch", "");
        if (march[0] && strcmp(march, "any") && strcmp(march, C.arch)) {
            ERR("架构不符：包是 %s，本机 %s", march, C.arch);
            json_free(man); json_free(st); goto out_d;
        }
    }

    /* 4) 收集清单 → 备份将被覆盖的文件 → 铺 payload */
    {
        char payload[PATHL];
        int i;

        join(payload, sizeof(payload), stage, "payload");
        collect_files(payload, "", &files);
        if (!files.n) { ERR("包里 payload/ 是空的"); json_free(man); json_free(st); goto out_d; }

        snprintf(backup, sizeof(backup), "%s/backup/%s/%s", C.root, id,
                 json_str(v, "ver", ""));
        for (i = 0; i < files.n; i++) {
            char src[PATHL], dst[PATHL];
            snprintf(src, sizeof(src), "%s/%s", C.dest, files.v[i]);
            if (file_exists(src)) {
                snprintf(dst, sizeof(dst), "%s/%s", backup, files.v[i]);
                if (copy_file(src, dst, 0) == 0) LOG("备份 %s", src);
            }
        }

        /* ★ 按文件铺，顺带报进度（install n/N） */
        for (i = 0; i < files.n; i++) {
            char src[PATHL], dst[PATHL];
            struct stat fst;
            job_write("install", i, files.n, "");
            snprintf(src, sizeof(src), "%s/%s", payload, files.v[i]);
            snprintf(dst, sizeof(dst), "%s/%s", C.dest, files.v[i]);
            if (lstat(src, &fst) == 0 && S_ISLNK(fst.st_mode)) {
                char tgt[PATHL];
                ssize_t r = readlink(src, tgt, sizeof(tgt) - 1);
                if (r > 0) { tgt[r] = 0; unlink(dst); symlink(tgt, dst); }
            } else if (copy_file(src, dst, (lstat(src, &fst) == 0) ? (fst.st_mode & 07777) : 0) != 0) {
                ERR("写文件失败（空间不足？），回滚已铺的文件");
                job_write("fail", 0, 0, "写文件失败（空间不足？）");
                rollback_files(&files, backup, C.dest);
                sl_free(&files); json_free(man); json_free(st); goto out_d;
            }
        }
        job_write("install", files.n, files.n, "");
        printf("  文件已就位（%d 个）\n", files.n);
    }

    /* 5) 跑安装脚本（失败则回滚 payload，不记入 installed、job 标记 fail） */
    job_write("script", 0, 0, "");
    {
        char hook[PATHL];
        join(hook, sizeof(hook), stage, "install.sh");
        if (file_exists(hook)) {
            char cmd[2048];
            const char *hr, *hb;
            printf("  执行 install.sh…\n");
            /* ★ 元数据从备用源拿的，install.sh 里补下大文件（vendor/）也先走备用 */
            hook_repos(&hr, &hb);
            snprintf(cmd, sizeof(cmd),
                     "PKG_ID='%s' PKG_VER='%s' PKG_ROOT='%s' PKG_REPO='%s' PKG_REPO_BACKUP='%s' "
                     "PKG_DEST='%s' sh '%s' 2>&1",
                     id, json_str(v, "ver", ""), C.root, hr, hb, C.dest, hook);
            if (system(cmd) != 0) {
                ERR("install.sh 返回非 0，安装失败，回滚已铺的文件");
                job_write("fail", 0, 0, "安装脚本执行失败（install.sh）");
                rollback_files(&files, backup, C.dest);
                {
                    char cmdrm[PATHL * 3];
                    snprintf(cmdrm, sizeof(cmdrm), "rm -rf '%s' '%s'", stage, zip);
                    if (system(cmdrm) != 0) { /* 忽略 */ }
                }
                sl_free(&files); json_free(man); json_free(st);
                goto out_d;
            }
        }
    }

    /* 记账到状态里，供 remove 用。
       ★ 这里必须**重新读一次** installed.json：依赖是在前面 ensure_deps 里装的，
         手里这份 st 是装依赖之前的快照，直接写回去会把依赖的记录抹掉。 */
    json_free(st);
    st = load_state();
        {
            char sp[PATHL];
            char *buf = malloc(65536);
            long n = 0, cap = 65536;
            jval *inst = json_get(st, "installed"), *e;
            int first = 1;

            state_path(sp, sizeof(sp));
            n += snprintf(buf + n, cap - n, "{\n  \"schema\": 1,\n  \"installed\": {");
            for (e = inst ? inst->child : NULL; e; e = e->next) {
                if (!strcmp(e->key, id)) continue;
                {
                    jval *fs = json_get(e, "files"), *f;
                    int f1 = 1;
                    n += snprintf(buf + n, cap - n,
                                  "%s\n    \"%s\": {\"ver\": \"%s\", \"at\": \"%s\", \"files\": [",
                                  first ? "" : ",", e->key, json_str(e, "ver", ""),
                                  json_str(e, "at", ""));
                    first = 0;
                    for (f = (fs && fs->t == J_ARR) ? fs->child : NULL; f; f = f->next) {
                        n += snprintf(buf + n, cap - n, "%s\"%s\"", f1 ? "" : ", ",
                                      f->t == J_STR ? f->s : "");
                        f1 = 0;
                    }
                    n += snprintf(buf + n, cap - n, "]}");
                }
            }
            {
                char now[32];
                time_t tt = time(NULL);
                struct tm tmv;
                int k;
                gmtime_r(&tt, &tmv);
                strftime(now, sizeof(now), "%Y-%m-%dT%H:%M:%SZ", &tmv);
                n += snprintf(buf + n, cap - n,
                              "%s\n    \"%s\": {\"ver\": \"%s\", \"at\": \"%s\", \"files\": [",
                              first ? "" : ",", id, json_str(v, "ver", ""), now);
                for (k = 0; k < files.n; k++) {
                    n += snprintf(buf + n, cap - n, "%s\"%s\"", k ? ", " : "", files.v[k]);
                }
                n += snprintf(buf + n, cap - n, "]}");
            }
            n += snprintf(buf + n, cap - n, "\n  }\n}\n");
            write_file_atomic(sp, buf, n);
            free(buf);
        }
    sl_free(&files);

    /* manifest.json 也留一份：`r106-pkg ui` 要靠它知道这个包声明了哪些菜单 */
    {
        char mh[PATHL], keep[PATHL], keepdir[PATHL];
        join(mh, sizeof(mh), stage, "manifest.json");
        if (file_exists(mh)) {
            snprintf(keepdir, sizeof(keepdir), "%s/%s", C.root, id);
            mkdirs(keepdir);
            snprintf(keep, sizeof(keep), "%s/manifest.json", keepdir);
            copy_file(mh, keep, 0644);
        }
    }

    /* 把 uninstall.sh 留在状态目录里，卸载时才找得到 */
    {
        char uh[PATHL], keep[PATHL], keepdir[PATHL];
        join(uh, sizeof(uh), stage, "uninstall.sh");
        if (file_exists(uh)) {
            snprintf(keepdir, sizeof(keepdir), "%s/%s", C.root, id);
            mkdirs(keepdir);
            snprintf(keep, sizeof(keep), "%s/uninstall.sh", keepdir);
            copy_file(uh, keep, 0755);
        }
    }

    printf("完成：%s %s\n", id, json_str(v, "ver", ""));
    job_write("done", 0, 0, "");
    rc = 0;

    /* 清理 */
    {
        char cmd[1536];
        snprintf(cmd, sizeof(cmd), "rm -rf '%s' '%s'", stage, zip);
        if (system(cmd) != 0) { /* 忽略 */ }
    }

out_d:
    if (rc != 0) {
        /* 走到这里说明中途失败；前面各分支可能已经写过更具体的 msg，
           只在还没写成 fail 时补一条兜底的 */
        char jp[PATHL], *cur = NULL;
        snprintf(jp, sizeof(jp), "%s/job", C.root);
        cur = slurp(jp, NULL);
        if (!cur || !strstr(cur, "phase=fail"))
            job_write("fail", 0, 0, "安装失败");
        free(cur);
    }
    json_free(d);
    return rc;
}

/* ------------------------------------------------------------------ 命令：remove */

static int cmd_remove(const char *id)
{
    jval *st = load_state();
    jval *e = state_entry(st, id);
    char hook[PATHL];

    if (!e) { ERR("%s 没有安装", id); json_free(st); return 1; }

    /* 安装时把 uninstall.sh 留在了 <root>/<id>/uninstall.sh */
    snprintf(hook, sizeof(hook), "%s/%s/uninstall.sh", C.root, id);
    if (file_exists(hook)) {
        char cmd[2048];
        const char *hr, *hb;
        printf("执行 uninstall.sh…\n");
        hook_repos(&hr, &hb);
        snprintf(cmd, sizeof(cmd),
                 "PKG_ID='%s' PKG_VER='%s' PKG_ROOT='%s' PKG_REPO='%s' PKG_REPO_BACKUP='%s' "
                 "PKG_DEST='%s' sh '%s' 2>&1",
                 id, json_str(e, "ver", ""), C.root, hr, hb, C.dest, hook);
        if (system(cmd) != 0) ERR("uninstall.sh 返回非 0");
    }

    {
        jval *files = json_get(e, "files");
        int n = 0;
        jval *f;
        for (f = (files && files->t == J_ARR) ? files->child : NULL; f; f = f->next) {
            char p[PATHL];
            snprintf(p, sizeof(p), "%s/%s", C.dest, f->t == J_STR ? f->s : "");
            if (unlink(p) == 0) n++;
        }
        printf("  删除 %d 个文件\n", n);
    }

    /* 从状态里摘掉 */
    {
        char sp[PATHL];
        char *buf = malloc(65536);
        long n = 0, cap = 65536;
        jval *inst = json_get(st, "installed"), *x;
        int first = 1;

        state_path(sp, sizeof(sp));
        n += snprintf(buf + n, cap - n, "{\n  \"schema\": 1,\n  \"installed\": {");
        for (x = inst ? inst->child : NULL; x; x = x->next) {
            jval *fs, *f;
            int f1 = 1;
            if (!strcmp(x->key, id)) continue;
            /* ★ 别把别人的 files 写成空数组 —— 那样以后卸载它就没法删文件了 */
            n += snprintf(buf + n, cap - n,
                          "%s\n    \"%s\": {\"ver\": \"%s\", \"at\": \"%s\", \"files\": [",
                          first ? "" : ",", x->key, json_str(x, "ver", ""),
                          json_str(x, "at", ""));
            first = 0;
            fs = json_get(x, "files");
            for (f = (fs && fs->t == J_ARR) ? fs->child : NULL; f; f = f->next) {
                n += snprintf(buf + n, cap - n, "%s\"%s\"", f1 ? "" : ", ",
                              f->t == J_STR ? f->s : "");
                f1 = 0;
            }
            n += snprintf(buf + n, cap - n, "]}");
        }
        n += snprintf(buf + n, cap - n, "\n  }\n}\n");
        write_file_atomic(sp, buf, n);
        free(buf);
    }

    /* 清掉这个包的元数据目录（manifest / uninstall.sh） */
    {
        char keepdir[PATHL], m1[PATHL], m2[PATHL];
        snprintf(keepdir, sizeof(keepdir), "%s/%s", C.root, id);
        snprintf(m1, sizeof(m1), "%s/manifest.json", keepdir);
        snprintf(m2, sizeof(m2), "%s/uninstall.sh", keepdir);
        unlink(m1); unlink(m2);
        rmdir(keepdir);
    }

    json_free(st);
    printf("已卸载 %s\n", id);
    return 0;
}

/* 已安装记录里的文件是否都还在（★ P040：只刷 system_webui 不清 userdata 时，
   installed.json 还在，但 / 和 /m_webui 已经被刷回出厂 —— "幽灵已安装"）。
   全部存在才算健康；缺任何一个都视为失效（应重装恢复）。 */
static int state_entry_alive(jval *e)
{
    jval *files = json_get(e, "files"), *f;

    if (!files || files->t != J_ARR) return 1;      /* 老记录没 files 字段：不判 */
    for (f = files->child; f; f = f->next) {
        char p[PATHL];

        if (f->t != J_STR || !f->s[0]) continue;
        snprintf(p, sizeof(p), "%s/%s", C.dest, f->s);
        if (access(p, F_OK) != 0) return 0;
    }
    return 1;
}

/* ------------------------------------------------------------------ 命令：status */

static int cmd_status(void)
{
    char *t = load_index(1, NULL);
    jval *root, *p;
    jval *st;
    int first = 1;

    st = load_state();
    if (!t) {
        printf("{\"retcode\":1,\"msg\":\"no index\"}\n");
        json_free(st);
        return 1;
    }
    root = json_parse(t);
    free(t);
    if (!root) { printf("{\"retcode\":1,\"msg\":\"bad index\"}\n"); json_free(st); return 1; }

    printf("{\"retcode\":0,\"count\":%d,\"packages\":[", (int)json_num(root, "count", 0));
    for (p = pkg_array(root); p; p = p->next) {
        const char *id = json_str(p, "id", "");
        jval *e = state_entry(st, id);
        const char *inst = "";
        int ghost = 0, has_update;

        if (e && json_str(e, "ver", "")[0]) {
            if (state_entry_alive(e)) inst = json_str(e, "ver", "");
            else ghost = 1;              /* 记录在但文件没了：当未安装，页面提示重装 */
        }
        has_update = (inst[0] && ver_cmp(json_str(p, "latest", ""), inst) > 0);
        {
            /* 依赖列表也带上，页面要显示"依赖：xxx" */
            char deps[512] = "";
            jval *rq = json_get(p, "requires");
            int d1 = 1;
            if (rq && rq->t == J_ARR) {
                jval *r;
                for (r = rq->child; r; r = r->next) {
                    if (r->t != J_STR || !r->s[0]) continue;
                    snprintf(deps + strlen(deps), sizeof(deps) - strlen(deps),
                             "%s\"%s\"", d1 ? "" : ",", r->s);
                    d1 = 0;
                }
            }
            printf("%s{\"id\":\"%s\",\"name\":\"%s\",\"latest\":\"%s\",\"installed\":\"%s\","
                   "\"update\":%d,\"ghost\":%d,\"size\":%.0f,\"total_size\":%.0f,"
                   "\"category\":\"%s\",\"requires\":[%s]}",
                   first ? "" : ",", id, json_str(p, "name", ""),
                   json_str(p, "latest", ""), inst, has_update ? 1 : 0, ghost,
                   json_num(p, "size", 0), json_num(p, "total_size", 0),
                   json_str(p, "category", ""), deps);
        }
        first = 0;
    }
    printf("]}\n");
    json_free(root);
    json_free(st);
    return 0;
}

/* ------------------------------------------------------------------ 命令：ui
 *
 * 把"已安装的包声明了哪些菜单"汇总成 JSON，给网页渲染侧边栏用。
 * 包的 manifest 里这么写：
 *   "ui": { "menu": [ { "id":"netacc", "group":"app", "label":"网络加速",
 *                       "label_en":"Network Accel", "icon":"netacc",
 *                       "page":"netacc.html", "order":40 } ] }
 * 装了就出现，卸了就消失 —— 前端不需要维护任何静态列表。
 */
static int cmd_ui(void)
{
    jval *st = load_state();
    jval *inst = json_get(st, "installed");
    jval *e;
    int first = 1;

    printf("{\"retcode\":0,\"menus\":[");
    for (e = inst ? inst->child : NULL; e; e = e->next) {
        char mf[PATHL], *t;
        jval *man, *ui, *menu;

        if (!state_entry_alive(e)) continue;     /* 文件已丢失的幽灵安装不出菜单 */
        snprintf(mf, sizeof(mf), "%s/%s/manifest.json", C.root, e->key);
        t = slurp(mf, NULL);
        if (!t) continue;
        man = json_parse(t);
        free(t);
        if (!man) continue;

        ui = json_get(man, "ui");
        menu = ui ? json_get(ui, "menu") : NULL;
        if (menu && menu->t == J_ARR) {
            jval *m;
            for (m = menu->child; m; m = m->next) {
                printf("%s{\"pkg\":\"%s\",\"ver\":\"%s\",\"id\":\"%s\",\"group\":\"%s\","
                       "\"label\":\"%s\",\"label_en\":\"%s\",\"icon\":\"%s\","
                       "\"page\":\"%s\",\"order\":%.0f}",
                       first ? "" : ",", e->key, json_str(e, "ver", ""),
                       json_str(m, "id", e->key),
                       json_str(m, "group", "app"),
                       json_str(m, "label", json_str(man, "name", e->key)),
                       json_str(m, "label_en", json_str(man, "name", e->key)),
                       json_str(m, "icon", ""),
                       json_str(m, "page", ""),
                       json_num(m, "order", 50));
                first = 0;
            }
        }
        json_free(man);
    }
    /* ★ P039：插件声明的全局样式表（manifest.ui.styles: ["style.css"]），
       前端 common.js 会按 /action/api/ext/<pkg>/<path> 动态注入 <link>。 */
    printf("],\"styles\":[");
    first = 1;
    for (e = inst ? inst->child : NULL; e; e = e->next) {
        char mf[PATHL], *t;
        jval *man, *ui, *styles;

        if (!state_entry_alive(e)) continue;     /* 同上：失效安装的样式也不注入 */
        snprintf(mf, sizeof(mf), "%s/%s/manifest.json", C.root, e->key);
        t = slurp(mf, NULL);
        if (!t) continue;
        man = json_parse(t);
        free(t);
        if (!man) continue;
        ui = json_get(man, "ui");
        styles = ui ? json_get(ui, "styles") : NULL;
        if (styles && styles->t == J_ARR) {
            jval *s;
            for (s = styles->child; s; s = s->next) {
                if (s->t != J_STR || !s->s[0]) continue;
                printf("%s{\"pkg\":\"%s\",\"ver\":\"%s\",\"path\":\"%s\"}",
                       first ? "" : ",", e->key, json_str(e, "ver", ""), s->s);
                first = 0;
            }
        }
        json_free(man);
    }
    printf("]}\n");
    json_free(st);
    return 0;
}

/* ------------------------------------------------------------------ 命令：update */

static int cmd_update(void)
{
    char *t = load_index(0, NULL);
    jval *root;
    int n = 0;

    if (!t) return 1;
    root = json_parse(t);
    if (!root) { ERR("索引不是合法 JSON"); free(t); return 1; }
    {
        jval *p;
        for (p = pkg_array(root); p; p = p->next) n++;
    }
    printf("索引已更新：%d 个包\n", n);
    json_free(root);
    free(t);
    return 0;
}

/* ------------------------------------------------------------------ main */

static void usage(void)
{
    printf(
        "r106-pkg %s —— R106 应用商店客户端\n"
        "\n"
        "用法:\n"
        "  r106-pkg update                  刷新索引\n"
        "  r106-pkg list                    列出可装包\n"
        "  r106-pkg search <关键字>         搜索\n"
        "  r106-pkg info <id>               看版本与说明\n"
        "  r106-pkg install <id>[@ver]      安装（默认最新）\n"
        "  r106-pkg install <id> --force    强制重装\n"
        "  r106-pkg install <id> --dry-run  只看会做什么\n"
        "  r106-pkg remove <id>             卸载\n"
        "  r106-pkg upgrade <id> | --all    升级\n"
        "  r106-pkg installed               已安装列表\n"
        "  r106-pkg status                  给网页用的 JSON\n"
        "  r106-pkg ui                      已装包声明的菜单（网页侧边栏用）\n"
        "  r106-pkg -v                      版本信息\n"
        "\n"
        "配置: %s\n"
        "  repo_url / backup_url / root / arch / token\n"
        "\n"
        "索引: {repo}/store/index.json ，包在 {repo}/{path}\n",
        VERSION, CONF_PATH);
}

int main(int argc, char **argv)
{
    const char *cmd;

    if (argc < 2 || !strcmp(argv[1], "-h") || !strcmp(argv[1], "--help")) {
        usage();
        return argc < 2 ? 1 : 0;
    }
    if (!strcmp(argv[1], "-v") || !strcmp(argv[1], "--version")) {
        printf("r106-pkg %s\n", VERSION);
        return 0;
    }

    load_cfg();
    cmd = argv[1];

    if (!strcmp(cmd, "update"))    return cmd_update();
    if (!strcmp(cmd, "list"))      return cmd_list(1);
    if (!strcmp(cmd, "status"))    return cmd_status();
    if (!strcmp(cmd, "ui"))        return cmd_ui();
    if (!strcmp(cmd, "installed")) return cmd_list(0);

    if (!strcmp(cmd, "search")) {
        if (argc < 3) { ERR("search 需要关键字"); return 1; }
        return cmd_search(argv[2]);
    }
    if (!strcmp(cmd, "info")) {
        if (argc < 3) { ERR("info 需要包名"); return 1; }
        return cmd_info(argv[2]);
    }
    if (!strcmp(cmd, "install")) {
        int i, force = 0, dry = 0;
        if (argc < 3) { ERR("install 需要包名"); return 1; }
        for (i = 3; i < argc; i++) {
            if (!strcmp(argv[i], "--force")) force = 1;
            else if (!strcmp(argv[i], "--dry-run")) dry = 1;
        }
        return do_install(argv[2], force, dry, 0);
    }
    if (!strcmp(cmd, "remove")) {
        if (argc < 3) { ERR("remove 需要包名"); return 1; }
        return cmd_remove(argv[2]);
    }
    if (!strcmp(cmd, "upgrade")) {
        if (argc < 3) { ERR("upgrade 需要包名或 --all"); return 1; }
        return do_install(argv[2], 1, 0, 0);
    }

    usage();
    return 1;
}

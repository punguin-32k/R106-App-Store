# 包格式规范 v1

一个包就是一个 **zip**。文件名建议 `<id>-<ver>.zip`，放在 `packages/<id>/` 下。

## 1. 目录结构

```
manifest.json          必需
payload/               必需（可以为空目录，但得有）
    usr/bin/xxx         → 装到 /usr/bin/xxx
    mnt/data/xxx        → 装到 /mnt/data/xxx
install.sh             可选，装完执行
uninstall.sh           可选，卸载前执行
```

`payload/` 下的**相对路径就是目标绝对路径**（去掉前导 `/`）。
客户端把 `payload/**` 原样铺到 `dest`（默认 `/`）下，保留文件权限位。

> 之所以用"镜像整棵文件树"而不是"逐个文件写路径"，是因为包作者直接
> `mkdir -p payload/usr/bin && cp` 就能打出来，不用维护一份路径清单。

## 2. manifest.json

```json
{
  "schema": 1,
  "id": "netacc",
  "ver": "1.0.0",
  "name": "网络加速",
  "arch": "aarch64",
  "description": "sing-box 分流，支持订阅与延迟测速",
  "requires": { "free_kb": 20000 }
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
`schema` | ✓ | 固定 `1` |
`id` | ✓ | 小写字母/数字/连字符，与索引里的 id 必须一致 |
`ver` | ✓ | 版本号，比较规则同索引（数字段按数值，短的小）|
`name` | | 显示名 |
`arch` | | `aarch64` / `arm` / `x86_64` / `any`；不填按 `any` |
`description` | | 一句话说明 |
`requires.free_kb` | | 安装前检查剩余空间（客户端可忽略，但建议实现）|

## 3. 安装脚本

`install.sh` / `uninstall.sh` 用 `sh` 执行，工作目录是解压根目录，环境变量：

| 变量 | 含义 |
|---|---|
`PKG_ID` | 包 id |
`PKG_VER` | 版本 |
`PKG_ROOT` | 客户端的状态目录（默认 `/mnt/data/pkgstore`）|
`PKG_REPO` | 主软件源地址（末尾不带 `/`）|
`PKG_REPO_BACKUP` | 备用软件源地址（可能为空）|
`PKG_DEST` | 安装根目录（默认 `/`）|

约定：

- **不要**在脚本里下载网络资源（客户端已经负责传输）；确实需要补下大文件时，按
  `PKG_REPO` → `PKG_REPO_BACKUP` 顺序循环，并给 curl 带 `--connect-timeout 10
  --speed-limit 2048 --speed-time 30`
- **不要**假设脚本能执行多次而不出问题（重装会再跑一次）
- 脚本返回非 0 **视为安装失败**：客户端会回滚已铺的 payload（有备份的还原、
  新增的删除），不把包记入 `installed.json`，任务状态记为 `fail`

示例（把服务加进开机自启）：

```sh
#!/bin/sh
[ -x /usr/bin/myapp ] || exit 1
grep -q myapp /etc/init.d/rc.local 2>/dev/null || \
    echo "/usr/bin/myapp -d" >> /etc/init.d/rc.local
```

## 4. 索引里的条目

包本身**不自带**校验值，校验值写在索引里（详见仓库 README 的 `store/` 结构）：

```json
{
  "ver": "1.0.0",
  "date": "2026-12-13",
  "size": 8112233,
  "sha256": "…",
  "path": "packages/netacc/netacc-1.0.0.zip",
  "notes": "首个版本",
  "channel": "stable"
}
```

客户端下载后按 `sha256` 校验，**不一致就删掉重下，绝不解压**。

## 5. 版本比较

按 `.` 和 `-` 切段：数字段按数值比（`P029` == `P29`），其它按字符串比；
一段相等继续比下一段，先结束的版本更小。

```
1.0.22-P028 < 1.0.22-P029 < 1.0.22-P030-test
1.0.9       < 1.0.10
1.0         < 1.0.1
```

## 6. 卸载

客户端按 `installed.json` 里记录的文件清单逐个删（`dest + 相对路径`），
然后删掉空目录。安装时被覆盖的原文件从 `<root>/backup/<id>/<ver>/` 恢复
（客户端会提示备份位置，但不自动恢复——避免把用户后来的修改盖掉）。

`uninstall.sh` 在删文件**之前**执行，用来停服务、清开机自启等。

---

## 7. 侧边栏入口（ui 声明）

包可以声明"装完之后网页侧边栏多一个入口"，卸载后入口自动消失。
前端不需要维护任何静态菜单表，只渲染 `r106-pkg ui` 的输出。

### manifest 里怎么写

```json
{
  "ui": {
    "menu": [
      {
        "id": "netacc",
        "group": "app",
        "label": "网络加速",
        "label_en": "Network Accel",
        "icon": "netacc",
        "page": "netacc.html",
        "order": 40
      }
    ]
  }
}
```

| 字段 | 说明 |
|---|---|
`id` | 菜单项唯一 id，建议与包 id 一致 |
`group` | 归到哪个分组；`app` 是商店应用的默认分组 |
`label` / `label_en` | 中英文显示名（缺省用 manifest.name）|
`icon` | 图标名（前端按名字找 `/images/<icon>.png`，没有就用首字母）|
`page` | 页面文件名，必须在 `payload/m_webui/webui/html/` 里随包安装 |
`order` | 组内排序，越小越靠前 |

一个包可以声明多个菜单（比如"网络加速" + "加速日志"）。

### 客户端怎么输出

```sh
$ r106-pkg ui
{"retcode":0,"menus":[
  {"pkg":"netacc","ver":"1.0.0","id":"netacc","group":"app",
   "label":"网络加速","label_en":"Network Accel","icon":"netacc",
   "page":"netacc.html","order":40}
]}
```

只列**已安装**的包；manifest 在安装时被复制到 `<root>/<id>/manifest.json`，
卸载时连目录一起删掉，所以状态天然跟着包走。

### 前端怎么用

1. 页面加载时 `GET /action/api/pkg/ui`（固件里的 ctl 转发到 `r106-pkg ui`）
2. 按 `group` 把条目注入到对应分组的 `<ul>`
3. 点菜单 → `settings.html#<id>` → 加载 `/html/<page>`
4. 包里删了页面但菜单还在时，前端要能优雅降级（提示"页面缺失，请重装"）

> 这一层是"前端自适应"的全部秘密：**包声明 UI，壳负责渲染**。

---

## 8. 插件后端（backend CGI）与全局样式

固件不内置任何插件业务。包可以自带一个后端可执行文件，由固件通用网关
`/action/api/ext/<pkg>/<path>` 按 CGI 风格调用：

```json
{
  "backend": "/mnt/data/pkgstore/ext/wallpaper",
  "ui": { "styles": ["style.css"] }
}
```

| 字段 | 说明 |
|---|---|
`backend` | 可执行文件绝对路径（放在 `payload/mnt/data/pkgstore/ext/` 下，安装时保留 755）|
`ui.styles` | 需要动态注入到后台页面的全局样式表（相对路径，前端拼成 `/action/api/ext/<pkg>/<path>`；后台 + 登录页都会注入）|

> **放哪儿**：`/`（system）是 37MB 的 UBIFS，固件本身就占了 95%，只剩 1.8MB 左右；
> 大文件/可执行后端请放 `payload/mnt/data/...`（userdata，30MB），页面放 `m_webui/` 即可。
> 空间检测 `/action/api/sysinfo` 会同时报 `/`、`/m_webui`、`/mnt/data` 三个分区。

### 网关调用约定（v510ctl `/action/api/ext/<pkg>/<path>[?query]`）

- 环境变量：`EXT_METHOD` `EXT_PKG` `EXT_PATH` `EXT_QUERY` `EXT_BODY_FILE`
  `EXT_CONTENT_LENGTH` `PKG_ROOT` `PKG_DEST`
- 请求 body 流式落到 `/tmp/r106_ext_body`，路径在 `EXT_BODY_FILE`（≤8MB）
- 程序 stdout：默认整段当 JSON；首行是 `Content-Type: xxx` 时按 CGI 头
  （头与体之间空一行）解析，用于 CSS 等非 JSON 响应
- 超时 30 秒、输出上限 64KB；stderr 最近一次写到 `/var/volatile/ext_err.log`
- 路径解析：manifest 在 `<root>/<id>/manifest.json`，缺 `backend` 返回
  `{"retcode":404,"msg":"package has no backend"}`

前端把接口写成 `/action/api/ext/<pkg>/...` 即可，固件与包彻底解耦；示例见
`src/ext/wallpaper.c`、`src/ext/netacc.c`（`src/ext/Makefile` 里 `make CROSS=...` 编译）。

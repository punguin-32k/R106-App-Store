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

约定：

- **不要**在脚本里下载网络资源（客户端已经负责传输）
- **不要**假设脚本能执行多次而不出问题（重装会再跑一次）
- 脚本失败**不会**回滚文件，但客户端会打印非 0 返回码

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

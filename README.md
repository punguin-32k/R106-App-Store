# R106-App-Store

> R106（美格 SRB876CB / 展锐 UDX710）的**应用商店后端**。
> 一个静态 ELF `r106-pkg`，加一个放索引和安装包的仓库 —— 没有服务器。

灵感来自 OpenWrt 的 opkg 和 iStoreOS 的 iStore，但更小：

- **只有后端**：网页由固件里的 webui 调 `r106-pkg`，本仓库不含前端
- **仓库即商店**：索引 `store/index.json` 和包 `packages/**.zip` 都在这个 git 仓库里，
  通过 raw / jsDelivr 分发，GitHub 免费当 CDN
- **单文件**：`r106-pkg` 是静态链接的 aarch64 ELF（约 40 KB），只依赖系统的 curl / unzip / sh

```
          r106-pkg                              GitHub 仓库
   ┌────────────────────┐              ┌──────────────────────────┐
   │ update  拉索引      │──raw/──────▶│ store/index.json          │
   │ list/info          │              │ store/packages/<id>.json  │
   │ install  下载+校验  │──raw/──────▶│ packages/<id>/*.zip       │
   │         解压+备份   │              └──────────────────────────┘
   │         跑 install.sh│
   │ remove  按清单删    │                        ▲
   └────────────────────┘                        │ git push
                                        ┌────────┴─────────┐
                                        │ tools/mkpkg.py   │
                                        │ （打包 + 更新索引）│
                                        └──────────────────┘
```

## 快速开始（设备上）

```sh
r106-pkg update                 # 拉索引
r106-pkg list                   # 看有什么
r106-pkg info netacc            # 看版本
r106-pkg install netacc         # 装最新版
r106-pkg install netacc@1.0.0   # 装指定版本
r106-pkg upgrade --all          # 全部升级
r106-pkg installed              # 装了啥
r106-pkg remove netacc          # 卸载
r106-pkg status                 # JSON，给网页用
```

配置：`/mnt/data/meig/etc/svc/pkgstore.ini`

```ini
[pkg]
repo_url=https://raw.githubusercontent.com/punguin-32k/R106-App-Store/main
backup_url=https://cdn.jsdelivr.net/gh/punguin-32k/R106-App-Store@main
root=/mnt/data/pkgstore        ; 状态、缓存、备份都在这儿
dest=/                         ; 安装目标前缀（测试时可指到别处）
arch=aarch64
token=
```

## 仓库布局

```
R106-App-Store/
├── src/                     r106-pkg 的源码（C，约 900 行）
├── Makefile                 make CROSS=aarch64-linux-gnu-
├── store/
│   ├── index.json           列表索引（摘要）
│   └── packages/<id>.json   单包详情（全部版本）
├── packages/<id>/          安装包本体
│   └── <id>-<ver>.zip
├── tools/mkpkg.py           打包工具（生成 zip + 更新索引）
└── docs/PACKAGE.md          包格式规范
```

## 包格式

一个 zip，里面：

```
manifest.json      必需，id/ver/name/arch
payload/           必需，文件树。payload/usr/bin/x → 装到 /usr/bin/x
install.sh         可选，装完执行
uninstall.sh       可选，卸载前执行（安装时会被留在 <root>/<id>/ 下）
```

`manifest.json`：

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

细节见 [docs/PACKAGE.md](docs/PACKAGE.md)。

## 安装流程（为什么这么设计）

1. **下载 + sha256 校验**：校验不过直接删，绝不解压
2. **解压到临时目录**：先看 manifest，确认 id / arch 对得上
3. **备份将被覆盖的文件**：`<root>/backup/<id>/<ver>/...`
4. **铺 payload**：`payload/**` → 目标路径
5. **跑 install.sh**：带 `PKG_ID / PKG_VER / PKG_ROOT / PKG_REPO / PKG_REPO_BACKUP / PKG_DEST` 环境变量；
   脚本返回非 0 视为安装失败：回滚已铺的 payload（有备份的还原、新增的删掉），不记入
   `installed.json`，job 标 `fail`
6. **记账**：`<root>/installed.json` 记住版本和文件清单，卸载时按清单删
7. **进度**：全程往 `<root>/job` 写一份 key=value（id/ver/phase/done/total/pid/ts/msg），
   phase 依次是 resolve → download → verify → extract → install(n/N) → script → done|fail；
   固件的 `/action/api/pkg/job` 读它并按 `pid` 判断进程是否还活着 —— 页面刷新后靠它把安装
   弹窗和进度条接回来。下载的 curl 带连接超时(10s)与低速放弃(30s < 2KB/s)，主站不通
   会很快切到备用源，不会一直卡在 0%。
8. **安装日志**：LOG()/ERR() 同时镜像到 `<root>/job.log`（每次安装清空），curl 的
   stderr（自带进度条 + 报错）也追加进去（下载不加 `-s`、加 `-N` 关闭缓冲）；
   固件 `/action/api/pkg/job` 顺手返回它最后 1.6KB（`log` 字段），弹窗日志区实时显示。

这样"装了一半失败"不会把设备搞成半死：文件都在备份里，`installed.json`
只在最后一步才写入。

## 发布一个包

```sh
# 1) 准备目录
mkdir -p build/netacc/payload/usr/bin
cp accelctl build/netacc/payload/usr/bin/
cat > build/netacc/manifest.json <<'EOF'
{"schema":1,"id":"netacc","ver":"1.0.0","name":"网络加速","arch":"aarch64"}
EOF

# 2) 打包 + 更新索引
python3 tools/mkpkg.py --dir build/netacc --out packages/netacc/netacc-1.0.0.zip \
    --index store --notes "首个版本：sing-box 分流 + 订阅 + 延迟测速"

# 3) 提交
git add -A && git commit -m "netacc: 1.0.0" && git push
```

## 许可

MIT

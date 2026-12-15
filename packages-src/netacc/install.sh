#!/bin/sh
# 网络加速 安装脚本（r106-pkg 调用）
#   PKG_REPO        商店仓库主地址（vendor/ 就在它下面）
#   PKG_REPO_BACKUP 备用源地址（主源拉不动时换它）
#   PKG_DEST        安装根（默认 /）
set -e
# ★ accelctl 的 BASE 是 /mnt/userdata/netacc（不是 /mnt/data/netacc —— 这俩是不同目录！）
BASE=/mnt/userdata/netacc
DEST="${PKG_DEST:-/}"
REPO="${PKG_REPO:-https://raw.githubusercontent.com/punguin-32k/R106-App-Store/main}"
BACKUP="${PKG_REPO_BACKUP:-}"

echo "[netacc] 准备目录 $BASE"
mkdir -p "$BASE"

# ---- 大文件不放包里，装的时候直接拉（避免解压时占两份空间）----
get_vendor() {
    f=$1
    [ -s "$BASE/$f" ] && { echo "[netacc] $f 已存在，跳过"; return 0; }
    for base in "$REPO" "$BACKUP"; do
        [ -n "$base" ] || continue
        echo "[netacc] 下载 $f ← $base/vendor/$f"
        if curl -fsSL -m 300 --connect-timeout 10 --speed-limit 2048 --speed-time 30 \
                -o "$BASE/$f.part" "$base/vendor/$f"; then
            mv -f "$BASE/$f.part" "$BASE/$f"
            return 0
        fi
        rm -f "$BASE/$f.part"
    done
    echo "[netacc] 下载 $f 失败（检查网络或稍后重试）"
    return 1
}

get_vendor sing-box.gz  || exit 1
get_vendor chnroute.txt.gz || true

# 首次解压国内 IP 段（rule 模式要用）
if [ -s "$BASE/chnroute.txt.gz" ] && [ ! -s "$BASE/chnroute.txt" ]; then
    gunzip -c "$BASE/chnroute.txt.gz" > "$BASE/chnroute.txt" 2>/dev/null || true
    echo "[netacc] chnroute 已解压"
fi

chmod 755 "$DEST/usr/bin/accelctl" 2>/dev/null || true
chmod 755 "$DEST/mnt/data/pkgstore/ext/netacc" 2>/dev/null || true

# ★ P040：旧版后端放在 /usr/libexec/r106（system 分区紧张），1.2.0 起迁到 userdata；
#   升级时把旧文件删掉，把 system 分区的空间还回去。
rm -f "$DEST/usr/libexec/r106/netacc" 2>/dev/null || true
rmdir "$DEST/usr/libexec/r106" 2>/dev/null || true

# ---- 开机自启（只有第一次装才建）----
if [ ! -f /etc/init.d/netacc ]; then
    cat > /etc/init.d/netacc <<'INIT'
#!/bin/sh
# netacc: 网络加速开机自启（由 accelctl 的 autostart 开关控制）
#
# ★ 必须丢后台：inittab 里 l5 是 wait 的，前台跑会把整个启动卡住
#   （accelctl boot 内部要等默认路由，最多 90 秒）。
[ -x /usr/bin/accelctl ] || exit 0
setsid /usr/bin/accelctl boot < /dev/null > /dev/null 2>&1 &
exit 0
INIT
    chmod 755 /etc/init.d/netacc
    ln -sf ../init.d/netacc /etc/rc5.d/S98netacc 2>/dev/null || true
    echo "[netacc] 已加入开机自启（默认关闭）"
fi

echo "[netacc] 安装完成"

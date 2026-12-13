#!/bin/sh
# 网络加速 安装脚本（由 r106-pkg 调用，PKG_ROOT=<状态目录>）
set -e
BASE=/mnt/data/netacc

echo "[netacc] 准备目录"
mkdir -p "$BASE"

# 首次解压国内 IP 段（sing-box rule 模式要用）
if [ -s "$BASE/chnroute.txt.gz" ] && [ ! -s "$BASE/chnroute.txt" ]; then
    gunzip -c "$BASE/chnroute.txt.gz" > "$BASE/chnroute.txt" 2>/dev/null || true
    echo "[netacc] chnroute 已解压"
fi

chmod 755 /usr/bin/accelctl 2>/dev/null || true

# 开机自启：init.d + rc5.d 软链（只有第一次装才建）
if [ ! -f /etc/init.d/netacc ]; then
    cat > /etc/init.d/netacc <<'INIT'
#!/bin/sh
# netacc: 网络加速开机自启（由 accelctl 的 autostart 开关控制）
[ -x /usr/bin/accelctl ] || exit 0
/usr/bin/accelctl boot
INIT
    chmod 755 /etc/init.d/netacc
    ln -sf ../init.d/netacc /etc/rc5.d/S98netacc 2>/dev/null || true
    echo "[netacc] 已加入开机自启（默认关闭，网页里打开）"
fi

echo "[netacc] 安装完成：/usr/bin/accelctl"

#!/bin/sh
# 卸载前执行：先停服务、拆规则，再让 r106-pkg 删文件
echo "[netacc] 停止服务"
[ -x /usr/bin/accelctl ] && /usr/bin/accelctl stop >/dev/null 2>&1 || true

rm -f /etc/rc5.d/S98netacc /etc/init.d/netacc

# 订阅和节点是用户数据，默认保留；要清干净就解开下面这行
# rm -rf /mnt/data/netacc
echo "[netacc] 已停止（用户订阅保留在 /mnt/data/netacc）"

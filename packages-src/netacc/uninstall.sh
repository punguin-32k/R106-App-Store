#!/bin/sh
echo "[netacc] 停止服务"
[ -x /usr/bin/accelctl ] && /usr/bin/accelctl stop >/dev/null 2>&1 || true
rm -f /etc/rc5.d/S98netacc /etc/init.d/netacc
# 订阅是用户数据，默认保留
# rm -rf /mnt/userdata/netacc
echo "[netacc] 已停止（订阅保留在 /mnt/userdata/netacc）"

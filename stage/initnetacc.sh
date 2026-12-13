#!/bin/sh
# netacc: 网络加速开机自启（由 accelctl 的 autostart 开关控制）
#
# ★ 必须丢后台：inittab 里 l5 是 wait 的，前台跑会把整个启动卡住
#   （accelctl boot 内部要等默认路由，最多 90 秒）。
[ -x /usr/bin/accelctl ] || exit 0
setsid /usr/bin/accelctl boot < /dev/null > /dev/null 2>&1 &
exit 0

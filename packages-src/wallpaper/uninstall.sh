#!/bin/sh
# 网页背景 卸载脚本
#
# 把用户数据一起收掉：不然后台还挂着那张图，但页面没了 —— 用户既看不到也改不了。
# 想保留的可以注释掉下面两行。
CFG=/mnt/data/meig/etc/svc/webbg.cfg
rm -f "$CFG"
rm -f /m_webui/webui/images/webbg_custom.png /m_webui/webui/images/webbg_custom.jpg
echo "[wallpaper] 已卸载（背景恢复默认）"

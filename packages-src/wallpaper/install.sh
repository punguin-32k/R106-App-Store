#!/bin/sh
# 网页背景 安装脚本（r106-pkg 调用）
#
# 页面本身没有任何可执行文件 —— 后端的图片上传 / CSS 生成一直在固件 ctl 里
# （/do/webbg、/do/webbg.css），这里只负责把页面装到位、把图片目录准备好。
set -e
DEST="${PKG_DEST:-/}"

mkdir -p "$DEST/m_webui/webui/images" 2>/dev/null || true

echo "[wallpaper] 安装完成（页面已就位，刷新后台即可在「软件」里看到）"

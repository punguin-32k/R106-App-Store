#!/bin/sh
# 网页背景 安装脚本（r106-pkg 调用）
#   PKG_DEST 安装根（默认 /）
#
# 真正干活的后端是包内 CGI（/mnt/data/pkgstore/ext/wallpaper），页面在 /m_webui；
# 这里只建图片目录、修一下权限，并清掉旧版本的后端文件。
set -e
DEST="${PKG_DEST:-/}"

mkdir -p "$DEST/m_webui/webui/images" 2>/dev/null || true
chmod 755 "$DEST/mnt/data/pkgstore/ext/wallpaper" 2>/dev/null || true

# ★ P040：1.1.0 把后端放在 /usr/libexec/r106（system 分区只剩 ~2MB），1.2.0 起改放
#   userdata；升级时顺手删掉旧文件，把 system 分区的空间还回去。
rm -f "$DEST/usr/libexec/r106/wallpaper" 2>/dev/null || true
rmdir "$DEST/usr/libexec/r106" 2>/dev/null || true

echo "[wallpaper] 安装完成（刷新后台 / 登录页即可生效）"

# 插件后端 CGI（静态 ELF，放到各包 payload 的 mnt/data/pkgstore/ext/ 下）
#
#   make CROSS=aarch64-linux-gnu-    交叉编（设备用）
#
# 产物：
#   packages-src/wallpaper/payload/mnt/data/pkgstore/ext/wallpaper
#   packages-src/netacc/payload/mnt/data/pkgstore/ext/netacc
#
# ★ P040：后端不放 /usr/libexec（system 分区只剩 ~2MB），改放 userdata。

CROSS   ?=
CC      := $(CROSS)gcc
CFLAGS  ?= -O2 -Wall -Wextra -std=gnu99
LDFLAGS ?= -static -s

WP_DIR = ../../packages-src/wallpaper/payload/mnt/data/pkgstore/ext
NA_DIR = ../../packages-src/netacc/payload/mnt/data/pkgstore/ext

all: wallpaper netacc

wallpaper: wallpaper.c
	mkdir -p $(WP_DIR)
	$(CC) $(CFLAGS) -o $(WP_DIR)/wallpaper wallpaper.c $(LDFLAGS)

netacc: netacc.c
	mkdir -p $(NA_DIR)
	$(CC) $(CFLAGS) -o $(NA_DIR)/netacc netacc.c $(LDFLAGS)

clean:
	rm -f $(WP_DIR)/wallpaper $(NA_DIR)/netacc

.PHONY: all clean wallpaper netacc

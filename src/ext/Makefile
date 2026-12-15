# 插件后端 CGI（静态 ELF，放到各包 payload 的 usr/libexec/r106/ 下）
#
#   make CROSS=aarch64-linux-gnu-    交叉编（设备用）
#
# 产物：
#   packages-src/wallpaper/payload/usr/libexec/r106/wallpaper
#   packages-src/netacc/payload/usr/libexec/r106/netacc

CROSS   ?=
CC      := $(CROSS)gcc
CFLAGS  ?= -O2 -Wall -Wextra -std=gnu99
LDFLAGS ?= -static -s

WP_DIR = ../../packages-src/wallpaper/payload/usr/libexec/r106
NA_DIR = ../../packages-src/netacc/payload/usr/libexec/r106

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

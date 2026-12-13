# r106-pkg —— 单文件静态 ELF
#
#   make                      本机编（调试用）
#   make CROSS=aarch64-linux-gnu-    交叉编（设备用，默认静态）

CROSS   ?=
# 注意：不能写 CC ?= $(CROSS)gcc —— make 内置 CC=cc 已经算"定义过"，
# ?= 不会生效，结果交叉编译出来还是 x86 的。
CC      := $(CROSS)gcc
CFLAGS  ?= -O2 -Wall -Wextra -std=gnu99
LDFLAGS ?= -static -s

BIN  = r106-pkg
OBJS = src/main.o src/net.o src/json.o src/util.o src/ini.o src/sha256.o

all: $(BIN)

$(BIN): $(OBJS)
	$(CC) $(CFLAGS) -o $@ $(OBJS) $(LDFLAGS)

src/%.o: src/%.c
	$(CC) $(CFLAGS) -Isrc -c -o $@ $<

clean:
	rm -f $(OBJS) $(BIN)

.PHONY: all clean

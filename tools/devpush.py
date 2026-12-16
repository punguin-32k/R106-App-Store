#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""开发用：通过设备的 /action/api/shell 通道把本地文件推到设备上。

设备没有 tftp/scp，也没有 base64 命令（只有 openssl base64），
所以走 base64 分块 + printf 追加 + openssl 解码。

用法：
    python tools/devpush.py <local> <remote>  [<local2> <remote2> ...]
"""
import base64
import hashlib
import hmac
import json
import os
import sys
import urllib.request

HOST = os.environ.get("DEV_HOST", "http://192.168.1.1")
USER = os.environ.get("DEV_USER", "admin")
PASS = os.environ.get("DEV_PASS", "admin")
COOKIE = None


def _hmac_md5(key, data):
    return hmac.new(key.encode(), data.encode(), hashlib.md5).hexdigest()


def login():
    """接口要求登录 cookie（MGSESSION）；按固件登录协议算 hmac 后取 Set-Cookie。"""
    body = json.dumps({
        "username": _hmac_md5("0123456789", USER),
        "password": _hmac_md5("0123456789", PASS),
    }).encode("utf-8")
    req = urllib.request.Request(HOST + "/goform/login", data=body,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=15) as r:
        ck = r.headers.get("Set-Cookie", "")
    return ck.split(";", 1)[0] if ck else ""
# 设备 /action/api/shell 的命令缓冲约 768 字节（实测 726 可用、776 被截断），
# 留足余量，每块 600 个 base64 字符。
CHUNK = 600


def shell(cmd, timeout=25):
    global COOKIE
    if not COOKIE:
        COOKIE = login()
    body = json.dumps({"cmd": cmd}).encode("utf-8")
    req = urllib.request.Request(HOST + "/action/api/shell", data=body,
                                 headers={"Content-Type": "application/json",
                                          "Cookie": COOKIE})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        raw = r.read().decode("utf-8", "replace")
    try:
        o = json.loads(raw)
    except Exception:
        raise SystemExit("bad response: %r" % raw[:300])
    if o.get("retcode") == 401:          # 会话过期/未登录：重新登录再试一次
        COOKIE = login()
        req = urllib.request.Request(HOST + "/action/api/shell", data=body,
                                     headers={"Content-Type": "application/json",
                                              "Cookie": COOKIE})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read().decode("utf-8", "replace")
        o = json.loads(raw)
    return o


def out(cmd, timeout=25):
    o = shell(cmd, timeout)
    return o.get("out", "")


def push(local, remote):
    data = open(local, "rb").read()
    b64 = base64.b64encode(data).decode("ascii")
    tmp = "/tmp/.push_%s.b64" % hashlib.md5(remote.encode()).hexdigest()[:8]
    out("rm -f %s" % tmp)
    n = 0
    for i in range(0, len(b64), CHUNK):
        seg = b64[i:i + CHUNK]
        o = shell("printf %s %s >> %s" % ("%s", seg, tmp))
        if o.get("retcode") != 0:
            raise SystemExit("chunk %d failed: %s" % (n, o))
        n += 1
    out("openssl base64 -d -A -in %s -out %s.tmp" % (tmp, remote))
    out("mv %s.tmp %s" % (remote, remote))
    out("rm -f %s" % tmp)
    want = hashlib.md5(data).hexdigest()
    got = out("md5sum %s 2>&1" % remote).strip().split(" ")[0]
    ok = (got == want)
    print("%-46s %s  %6d B  chunks=%d" % (remote, "OK " if ok else "BAD", len(data), n))
    if not ok:
        print("   want=%s got=%s" % (want, got))
    return ok


def main(argv):
    if len(argv) < 3 or len(argv) % 2 == 0:
        raise SystemExit(__doc__)
    allok = True
    for i in range(1, len(argv), 2):
        allok = push(argv[i], argv[i + 1]) and allok
    raise SystemExit(0 if allok else 1)


if __name__ == "__main__":
    main(sys.argv)

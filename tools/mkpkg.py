#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""mkpkg.py —— 把 build/<id>/ 打成 packages/<id>/<id>-<ver>.zip，并更新索引。

只用标准库。

    python3 tools/mkpkg.py --dir build/netacc \
        --out packages/netacc/netacc-1.0.0.zip \
        --index store --notes "首个版本"

会做四件事：
  1. 读 manifest.json，校验 id/ver/name/arch
  2. 打包（payload 里的权限位保留）
  3. 算 sha256 / size
  4. 更新 store/packages/<id>.json 与 store/index.json
"""

import argparse
import hashlib
import json
import os
import re
import sys
import zipfile
from datetime import datetime, timezone


def die(msg):
    sys.stderr.write("mkpkg: %s\n" % msg)
    raise SystemExit(1)


def now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def today():
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def read_json(p, default=None):
    try:
        with open(p, "r", encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def write_json(p, obj):
    os.makedirs(os.path.dirname(os.path.abspath(p)), exist_ok=True)
    tmp = p + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, p)


def ver_key(v):
    parts = re.split(r"[.\-]", str(v or ""))
    key = []
    for p in parts:
        if p.isdigit():
            key.append((0, int(p), ""))
        else:
            m = re.match(r"^(.*?)(\d+)$", p)
            key.append((1, m.group(1), (0, int(m.group(2)))) if m else (1, p, (1, "")))
    return key


def mode_for(rel, st):
    """决定文件在包里的权限位。

    Windows 上打包时 os.stat().st_mode 没有真正的 exec 位（chmod 655 只影响只读），
    所以这里补一套推断规则，否则装到设备上脚本是 666，跑不起来。
    优先用源文件的 exec 位；没有就按路径猜。
    """
    if st.st_mode & 0o111:
        return st.st_mode & 0o7777
    low = rel.lower()
    if ("/bin/" in "/" + low) or ("/sbin/" in "/" + low) or ("/init.d/" in "/" + low) \
            or ("/libexec/" in "/" + low) \
            or ("/pkgstore/ext/" in "/" + low) \
            or low.endswith(".sh") or low.endswith(".run"):
        return 0o755
    return 0o644


def zip_dir(src, out):
    """打包：保留相对路径与权限位（zip 用 external_attr 存 mode）"""
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    n = 0
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for root, dirs, files in os.walk(src):
            dirs.sort()
            for fn in sorted(files):
                full = os.path.join(root, fn)
                rel = os.path.relpath(full, src).replace(os.sep, "/")
                zi = zipfile.ZipInfo(rel)
                st = os.stat(full)
                zi.date_time = datetime.fromtimestamp(st.st_mtime).timetuple()[:6]
                # create_system 必须是 3(Unix)，否则 unzip 会忽略 external_attr 里的权限位，
                # 装到设备上脚本就变成 644、跑不起来
                zi.create_system = 3
                zi.external_attr = (mode_for(rel, st) & 0xFFFF) << 16
                zi.compress_type = zipfile.ZIP_DEFLATED
                with open(full, "rb") as f:
                    z.writestr(zi, f.read())
                n += 1
    return n


def main():
    ap = argparse.ArgumentParser(prog="mkpkg", description="打 R106 应用商店的包")
    ap.add_argument("--dir", required=True, help="包目录（含 manifest.json 与 payload/）")
    ap.add_argument("--out", required=True, help="输出 zip 路径")
    ap.add_argument("--index", default="store", help="索引目录（默认 store）")
    ap.add_argument("--notes", default="", help="这个版本的更新说明")
    ap.add_argument("--channel", default="stable", choices=["stable", "beta", "test"])
    ap.add_argument("--date", default="")
    a = ap.parse_args()

    src = os.path.abspath(a.dir)
    man_path = os.path.join(src, "manifest.json")
    man = read_json(man_path)
    if not man:
        die("找不到 %s" % man_path)
    for k in ("id", "ver"):
        if not man.get(k):
            die("manifest 缺 %s" % k)
    if man.get("schema") != 1:
        die("manifest.schema 必须是 1")
    if not os.path.isdir(os.path.join(src, "payload")):
        die("缺少 payload/ 目录（哪怕空目录也要有）")

    pid, ver = man["id"], man["ver"]
    n = zip_dir(src, a.out)
    data = open(a.out, "rb").read()
    sha = hashlib.sha256(data).hexdigest()
    size = len(data)
    # 安装时另外下载的 vendor 组件（如 sing-box.gz）：包体 size 只是 zip，
    # total_size = zip + 这些组件，供页面显示真实"大小"；下载/校验/进度一律仍用 zip 的 size。
    extra_size = 0
    for d in (man.get("extra_downloads") or []):
        try:
            extra_size += int(d.get("size") or 0)
        except Exception:
            pass
    total_size = size + extra_size

    rel = os.path.relpath(os.path.abspath(a.out),
                          os.path.abspath(os.path.join(a.index, "..")))
    rel = rel.replace(os.sep, "/")
    print("包：%s" % a.out)
    print("  %d 个文件  %.1f KB  sha256=%s" % (n, size / 1024.0, sha[:16]))

    # ---- 单包详情 ----
    pkg_dir = os.path.join(a.index, "packages")
    pdetail = os.path.join(pkg_dir, pid + ".json")
    meta = read_json(pdetail) or {
        "schema": 1, "id": pid, "name": man.get("name") or pid,
        "summary": man.get("description", ""), "description": man.get("description", ""),
        "category": man.get("category", "other"), "arch": man.get("arch", "any"),
        "homepage": "", "latest": "", "versions": [],
    }
    meta["schema"] = 1
    meta["name"] = man.get("name") or meta.get("name") or pid
    if man.get("arch"):
        meta["arch"] = man["arch"]
    if man.get("description"):
        meta["summary"] = man["description"]
    meta["versions"] = [v for v in meta.get("versions", []) if v.get("ver") != ver]
    # 依赖写进"版本"一级：客户端在下载之前就要知道要装什么
    reqs = man.get("requires") or []
    if isinstance(reqs, str):
        reqs = [reqs]
    meta["versions"].insert(0, {
        "ver": ver,
        "date": a.date or today(),
        "size": size,
        "total_size": total_size,
        "sha256": sha,
        "path": rel,
        "notes": a.notes,
        "channel": a.channel,
        "requires": reqs,
    })
    meta["versions"].sort(key=lambda v: ver_key(v["ver"]), reverse=True)
    meta["latest"] = meta["versions"][0]["ver"]
    meta["updated"] = today()
    write_json(pdetail, meta)

    # ---- 总索引 ----
    ipath = os.path.join(a.index, "index.json")
    idx = read_json(ipath) or {"schema": 1, "generated": now_iso(),
                               "count": 0, "packages": []}
    rows = [p for p in idx.get("packages", []) if p.get("id") != pid]
    rows.append({
        "id": pid,
        "name": meta["name"],
        "summary": meta.get("summary", ""),
        "category": meta.get("category", "other"),
        "arch": meta.get("arch", "any"),
        "latest": meta["latest"],
        "updated": meta["updated"],
        "size": size,
        "total_size": total_size,
        "path": rel,
        "requires": reqs,
        "versions": len(meta["versions"]),
    })
    idx["packages"] = sorted(rows, key=lambda r: r["id"])
    idx["count"] = len(idx["packages"])
    idx["generated"] = now_iso()
    write_json(ipath, idx)

    print("  索引已更新：%s（latest=%s，共 %d 个包）"
          % (ipath, meta["latest"], idx["count"]))


if __name__ == "__main__":
    main()

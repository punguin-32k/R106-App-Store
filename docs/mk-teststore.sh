#!/bin/sh
# 在 VM 上造一个本地测试商店，验证 r106-pkg 的 update/list/info/install/remove
set -e

R=/tmp/pkgtest
rm -rf "$R"
mkdir -p "$R/store/packages" "$R/packages/hello" "$R/build/hello/payload/opt/hello" "$R/target" "$R/state"

cd "$R/build/hello"

cat > payload/opt/hello/hello.sh <<'EOF'
#!/bin/sh
echo "hello from pkg"
EOF
chmod 755 payload/opt/hello/hello.sh

cat > manifest.json <<'EOF'
{"schema":1,"id":"hello","ver":"1.0.0","name":"Hello 测试包","arch":"any"}
EOF

cat > install.sh <<'EOF'
#!/bin/sh
echo "[install] PKG_ID=$PKG_ID PKG_VER=$PKG_VER"
echo "installed $(date)" > "$PKG_ROOT/hello.marker"
EOF

zip -qr "$R/packages/hello/hello-1.0.0.zip" manifest.json payload install.sh

S=$(sha256sum "$R/packages/hello/hello-1.0.0.zip" | cut -d' ' -f1)
Z=$(stat -c%s "$R/packages/hello/hello-1.0.0.zip")

cat > "$R/store/index.json" <<EOF
{"schema":1,"generated":"2026-12-13T05:45:00Z","count":1,"packages":[
 {"id":"hello","name":"Hello 测试包","summary":"联调用的小包","category":"test","arch":"any",
  "latest":"1.0.0","updated":"2026-12-13","size":$Z,"path":"packages/hello/hello-1.0.0.zip","versions":1}]}
EOF

cat > "$R/store/packages/hello.json" <<EOF
{"schema":1,"id":"hello","name":"Hello 测试包","summary":"联调用的小包","description":"",
 "category":"test","arch":"any","latest":"1.0.0",
 "versions":[{"ver":"1.0.0","date":"2026-12-13","size":$Z,"sha256":"$S",
              "path":"packages/hello/hello-1.0.0.zip","notes":"首个版本","channel":"stable"}]}
EOF

cat > /tmp/pkgtest.ini <<EOF
[pkg]
repo_url=http://127.0.0.1:8899
backup_url=
root=$R/state
dest=$R/target
arch=x86_64
EOF

echo "store ready: $Z bytes  sha=${S%??????????????????????????????????????????????????????}…"
find "$R/store" "$R/packages" -type f | sort

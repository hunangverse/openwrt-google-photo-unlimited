#!/bin/sh
# Build .ipk tanpa OpenWrt SDK: ipk = ar(debian-binary, control.tar.gz, data.tar.gz)
set -e
cd "$(dirname "$0")"
chmod -R a+rX files control
chmod 755 files/usr/libexec/google-unlimited control/postinst control/prerm
rm -rf build files/usr/libexec/__pycache__ && mkdir -p build
echo "2.0" > build/debian-binary
tar --owner=0 --group=0 -czf build/control.tar.gz -C control .
tar --owner=0 --group=0 -czf build/data.tar.gz -C files .
OUT="luci-app-google-unlimited_1.1.0_all.ipk"
rm -f "$OUT"
tar --owner=0 --group=0 -czf "$OUT" -C build debian-binary control.tar.gz data.tar.gz
echo "built $OUT ($(wc -c < "$OUT") bytes)"

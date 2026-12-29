#!/bin/sh
# Hapus Google Photo Unlimited dari OpenWrt.
# Data (kredensial, database, folder pantauan) TIDAK dihapus kecuali
# GU_PURGE=1. Contoh: GU_PURGE=1 sh uninstall.sh
set -e

HOME_DIR="$(uci -q get google-unlimited.main.home || echo /opt/google-unlimited)"

/etc/init.d/google-unlimited stop 2>/dev/null || true
/etc/init.d/google-unlimited disable 2>/dev/null || true
rm -f /etc/init.d/google-unlimited /usr/bin/google-unlimited-login
opkg remove luci-app-google-unlimited >/dev/null 2>&1 || true
uci -q delete google-unlimited.main && uci -q commit google-unlimited || true

if [ "$GU_PURGE" = "1" ]; then
	rm -rf "$HOME_DIR"
	echo "Google Photo Unlimited dan datanya di $HOME_DIR sudah dihapus."
else
	echo "Google Photo Unlimited dihapus. Data tetap ada di $HOME_DIR"
	echo "(hapus manual bila tidak perlu: rm -rf $HOME_DIR)"
fi

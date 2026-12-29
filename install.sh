#!/bin/sh
# Google Photo Unlimited untuk OpenWrt — installer satu perintah.
#
#   wget -qO- https://raw.githubusercontent.com/hunangverse/openwrt-google-photo-unlimited/main/install.sh | sh
#
# Opsi lewat environment:
#   GU_HOME=/mnt/sda1/google-unlimited   lokasi data (default /opt/google-unlimited)
#   GU_WATCH="/mnt/sda1/Google Photo"    folder pantauan (default $GU_HOME/photos)
#   GU_TOKEN=...                         oauth_token, login langsung (opsional)
#   GU_REPO=owner/repo                   sumber unduhan (default repo resmi)
set -e

REPO="${GU_REPO:-hunangverse/openwrt-google-photo-unlimited}"
RAW="https://raw.githubusercontent.com/$REPO/main"
REL="https://github.com/$REPO/releases/latest/download"
HOME_DIR="${GU_HOME:-/opt/google-unlimited}"
WATCH_DIR="${GU_WATCH:-$HOME_DIR/photos}"

say() { printf '%s\n' "$*"; }
die() { say "Gagal: $*"; exit 1; }

# --- cek perangkat -----------------------------------------------------------
[ -f /etc/openwrt_release ] || die "ini bukan OpenWrt."
ARCH="$(uname -m)"
[ "$ARCH" = "aarch64" ] || die "arsitektur $ARCH belum didukung, saat ini hanya aarch64 (ARM 64-bit)."

# tanya lokasi bila terminal interaktif dan belum ditentukan lewat env
if [ -z "$GU_HOME" ] && [ -r /dev/tty ]; then
	printf 'Lokasi data [%s]: ' "$HOME_DIR" > /dev/tty
	read -r ans < /dev/tty || ans=""
	[ -n "$ans" ] && HOME_DIR="$ans" && WATCH_DIR="${GU_WATCH:-$HOME_DIR/photos}"
fi
if [ -z "$GU_WATCH" ] && [ -r /dev/tty ]; then
	printf 'Folder pantauan foto/video [%s]: ' "$WATCH_DIR" > /dev/tty
	read -r ans < /dev/tty || ans=""
	[ -n "$ans" ] && WATCH_DIR="$ans"
fi

# ruang kosong minimal ~80 MB (binary 19 MB + python)
PARENT="$(dirname "$HOME_DIR")"
mkdir -p "$PARENT" 2>/dev/null || true
FREE_KB="$(df -k "$PARENT" 2>/dev/null | awk 'NR==2 {print $4}')"
if [ -n "$FREE_KB" ] && [ "$FREE_KB" -lt 81920 ]; then
	die "ruang kosong di $PARENT kurang dari 80 MB. Pakai lokasi lain, contoh: GU_HOME=/mnt/sda1/google-unlimited sh install.sh"
fi

# --- unduh -------------------------------------------------------------------
dl() { # dl <url> <tujuan>
	if command -v curl >/dev/null 2>&1; then
		curl -fsSL -o "$2" "$1"
	else
		wget -qO "$2" "$1"
	fi
}

say "Memasang dependensi..."
opkg update >/dev/null 2>&1 || true
opkg install python3 python3-sqlite3 ca-bundle >/dev/null 2>&1 || \
	die "gagal memasang python3. Cek koneksi internet dan ruang penyimpanan."
command -v curl >/dev/null 2>&1 || opkg install curl >/dev/null 2>&1 || true

say "Mengunduh Google Photo Unlimited..."
mkdir -p "$HOME_DIR" "$WATCH_DIR"
dl "$REL/gotohp-cli-aarch64" "$HOME_DIR/gotohp-cli" || die "unduh gotohp-cli gagal."
dl "$RAW/watcher.py" "$HOME_DIR/watcher.py" || die "unduh watcher.py gagal."
dl "$RAW/files/etc/init.d/google-unlimited" /etc/init.d/google-unlimited || die "unduh init script gagal."
chmod +x "$HOME_DIR/gotohp-cli" /etc/init.d/google-unlimited

# folder pantauan: pertahankan yang sudah ada saat upgrade
[ -s "$HOME_DIR/watch_dirs.txt" ] || printf '%s\n' "$WATCH_DIR" > "$HOME_DIR/watch_dirs.txt"
[ -f "$HOME_DIR/gotohp.config" ] || : > "$HOME_DIR/gotohp.config"
chmod 600 "$HOME_DIR/gotohp.config"

# konfigurasi UCI
uci -q set google-unlimited.main=google-unlimited
uci -q set google-unlimited.main.home="$HOME_DIR"
uci -q set google-unlimited.main.interval='60'
uci -q commit google-unlimited

# helper login
cat > /usr/bin/google-unlimited-login <<EOF
#!/bin/sh
# Login Google Photo Unlimited: tempel oauth_token, Enter.
echo "Ambil oauth_token dari browser (panduan lengkap di LuCI > Services > Google Photo Unlimited)."
printf 'oauth_token: '
read -r TOKEN
[ -n "\$TOKEN" ] || { echo "Token kosong, batal."; exit 1; }
printf '%s' "\$TOKEN" | "$HOME_DIR/gotohp-cli" --config "$HOME_DIR/gotohp.config" creds add - || exit 1
chmod 600 "$HOME_DIR/gotohp.config"
/etc/init.d/google-unlimited restart
echo "Login berhasil, upload otomatis mulai."
EOF
chmod +x /usr/bin/google-unlimited-login

# --- LuCI app (bila LuCI terpasang) ------------------------------------------
if [ -d /www/luci-static ]; then
	say "Memasang tampilan LuCI..."
	if dl "$REL/luci-app-google-unlimited_1.1.0_all.ipk" /tmp/luci-app-google-unlimited.ipk; then
		opkg install /tmp/luci-app-google-unlimited.ipk >/dev/null 2>&1 || \
			say "Peringatan: LuCI app gagal dipasang, service tetap jalan."
		rm -f /tmp/luci-app-google-unlimited.ipk
	fi
fi

# --- login (opsional, bisa nanti) --------------------------------------------
if [ -n "$GU_TOKEN" ]; then
	printf '%s' "$GU_TOKEN" | "$HOME_DIR/gotohp-cli" --config "$HOME_DIR/gotohp.config" creds add - \
		|| die "login dengan GU_TOKEN gagal."
elif [ ! -s "$HOME_DIR/gotohp.config" ] && [ -r /dev/tty ]; then
	say ""
	say "Login akun Google (boleh dilewati, tekan Enter saja):"
	say "1. Buka https://accounts.google.com/embedded/setup/v2/android"
	say "2. Login, klik I agree (halaman muter terus itu normal)"
	say "3. DevTools (F12) > Application > Cookies > salin nilai oauth_token"
	printf 'oauth_token: ' > /dev/tty
	read -r TOKEN < /dev/tty || TOKEN=""
	if [ -n "$TOKEN" ]; then
		printf '%s' "$TOKEN" | "$HOME_DIR/gotohp-cli" --config "$HOME_DIR/gotohp.config" creds add - \
			|| say "Peringatan: login gagal, coba lagi nanti lewat LuCI atau google-unlimited-login."
	fi
fi

# --- nyalakan ----------------------------------------------------------------
/etc/init.d/google-unlimited enable
/etc/init.d/google-unlimited restart

say ""
say "Selesai. Google Photo Unlimited terpasang dan berjalan."
say "  Folder pantauan : $(head -n1 "$HOME_DIR/watch_dirs.txt")"
say "  Pengaturan      : LuCI > Services > Google Photo Unlimited"
if [ -s "$HOME_DIR/gotohp.config" ]; then
	say "  Status          : sudah login, taruh foto/video di folder pantauan."
else
	say "  Status          : belum login. Login lewat LuCI atau perintah: google-unlimited-login"
fi

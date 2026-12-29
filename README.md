# Google Photo Unlimited untuk OpenWrt

Upload foto & video dari router OpenWrt ke Google Photos secara otomatis.
Taruh file di folder pantauan (misalnya folder NAS/Samba), maksimal 1 menit
kemudian file mulai diupload. File yang sudah terupload tidak diupload ulang.

Dilengkapi tampilan LuCI (**Services → Google Photo Unlimited**) berisi
panduan langkah demi langkah, status, riwayat upload, dan log.

## Syarat

- **Tidak perlu Docker.** Semuanya jalan native di OpenWrt: service procd
  biasa + Python + satu binary. Tidak ada container yang dipasang.
- OpenWrt arsitektur **aarch64** (ARM 64-bit), misalnya STB/TV box Armbian,
  Raspberry Pi 3/4/5, router ARM64.
- Ruang kosong minimal ±80 MB (binary 19 MB + Python). Kalau penyimpanan
  internal sempit, pasang di harddisk/flashdisk USB (lihat opsi di bawah).
- Koneksi internet.

## Pasang (satu perintah)

SSH ke router, lalu tempel:

```sh
wget -qO- https://raw.githubusercontent.com/hunangverse/openwrt-google-photo-unlimited/main/install.sh | sh
```

Installer akan menanyakan lokasi data dan folder pantauan (tekan Enter untuk
default), memasang dependensi, binary, service, dan tampilan LuCI, lalu
menawarkan login saat itu juga. Semua langsung berjalan otomatis dan
menyala sendiri setiap router boot.

Opsi tanpa tanya-jawab:

```sh
# data + folder pantauan di harddisk USB
GU_HOME=/mnt/sda1/google-unlimited GU_WATCH="/mnt/sda1/Google Photo" \
  sh -c "$(wget -qO- https://raw.githubusercontent.com/hunangverse/openwrt-google-photo-unlimited/main/install.sh)"
```

## Login akun Google

Upload tidak jalan sebelum login. Cara termudah: buka LuCI →
**Services → Google Photo Unlimited** → ikuti **Langkah 1** di sana.
Atau lewat SSH: `google-unlimited-login`.

Ringkasnya:

1. Di browser HP/komputer buka
   <https://accounts.google.com/embedded/setup/v2/android>, login akun
   Google tujuan, klik **I agree** (halaman muter terus itu normal).
2. Buka DevTools (F12) → Application/Storage → Cookies →
   `https://accounts.google.com`.
3. Salin nilai cookie **oauth_token**.
4. Tempel token itu di LuCI (Langkah 1) atau di `google-unlimited-login`.

Token hanya disimpan di router kamu (`gotohp.config`, izin 600).
Jangan bagikan token ke siapa pun.

## Cara pakai

1. Taruh foto/video di folder pantauan (default `/opt/google-unlimited/photos`,
   bisa diganti di LuCI Langkah 2 — satu folder per baris, subfolder ikut).
2. Tunggu maksimal 1 menit. Pantau hasil & log di LuCI Langkah 3.
3. Selesai. Berikutnya otomatis, termasuk setelah router reboot.

Format yang diupload: jpg, jpeg, png, gif, webp, heic, heif, bmp, tiff,
avif, mp4, mov, mkv, avi, webm, 3gp, m4v, mpg, mpeg, wmv.

## Perintah berguna

```sh
/etc/init.d/google-unlimited restart   # pindai sekarang
/etc/init.d/google-unlimited stop      # berhenti sementara
google-unlimited-login                 # login / ganti akun
logread | grep watcher                 # lihat log
```

## Hapus

```sh
wget -qO- https://raw.githubusercontent.com/hunangverse/openwrt-google-photo-unlimited/main/uninstall.sh | sh
```

Data (kredensial & riwayat) tidak ikut terhapus kecuali `GU_PURGE=1`.

## Catatan

- Proyek ini memakai [gotohp](https://github.com/xob0t/gotohp) (MIT) sebagai
  mesin upload; binary `gotohp-cli` aarch64 disediakan di halaman Releases
  repo ini karena upstream belum menyediakan build Linux ARM64.
- Ini klien tidak resmi. Gunakan dengan akun dan risiko kamu sendiri;
  Google dapat mengubah layanannya sewaktu-waktu.
- Lisensi: MIT (lihat `LICENSE` dan `NOTICE`).

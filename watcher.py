#!/usr/bin/env python3
"""Watcher Google Photo Unlimited untuk OpenWrt.

Memindai folder di watch_dirs.txt secara berkala, menunggu file stabil,
lalu mengupload foto/video baru ke Google Photos via gotohp-cli.
File yang sudah terupload dicatat (SHA-256) di gphotos.db agar tidak
diupload ulang. Tidak upload apa pun sebelum gotohp.config berisi
kredensial (login dulu lewat LuCI atau `google-unlimited-login`).

Lokasi data: env GU_HOME (default /opt/google-unlimited).
Interval pindai: env GU_INTERVAL detik (default 60).
"""
import hashlib
import os
import sqlite3
import subprocess
import time

BASE = os.environ.get("GU_HOME", "/opt/google-unlimited")
INTERVAL = max(10, int(os.environ.get("GU_INTERVAL", "60")))
CLI = os.path.join(BASE, "gotohp-cli")
CONFIG = os.path.join(BASE, "gotohp.config")
WATCH_FILE = os.path.join(BASE, "watch_dirs.txt")
DB = os.path.join(BASE, "gphotos.db")
EXTS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".heic", ".heif", ".bmp",
        ".tiff", ".tif", ".avif", ".mp4", ".mov", ".mkv", ".avi", ".webm",
        ".3gp", ".m4v", ".mpg", ".mpeg", ".wmv"}


def log(msg):
    print(time.strftime("%Y-%m-%d %H:%M:%S"), msg, flush=True)


def watch_dirs():
    try:
        with open(WATCH_FILE) as f:
            return [l.strip() for l in f if l.strip()]
    except OSError:
        return []


def has_creds():
    try:
        return os.path.getsize(CONFIG) > 0
    except OSError:
        return False


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    os.makedirs(BASE, exist_ok=True)
    db = sqlite3.connect(DB)
    db.execute("CREATE TABLE IF NOT EXISTS uploaded "
               "(hash TEXT PRIMARY KEY, path TEXT, size INTEGER, ts INTEGER)")
    db.commit()
    log("watcher mulai, folder: %s" % watch_dirs())
    while True:
        if not has_creds():
            log("belum ada kredensial di gotohp.config, menunggu login")
            time.sleep(INTERVAL)
            continue
        for root in watch_dirs():
            for dirpath, _dirs, files in os.walk(root):
                for name in files:
                    if os.path.splitext(name)[1].lower() not in EXTS:
                        continue
                    path = os.path.join(dirpath, name)
                    try:
                        st1 = os.stat(path)
                        time.sleep(3)
                        st2 = os.stat(path)
                    except OSError:
                        continue
                    if st1.st_size != st2.st_size or st1.st_mtime != st2.st_mtime:
                        continue  # masih ditulis, coba lagi siklus berikut
                    try:
                        digest = sha256(path)
                    except OSError as e:
                        log("gagal baca %s: %s" % (path, e))
                        continue
                    if db.execute("SELECT 1 FROM uploaded WHERE hash=?",
                                  (digest,)).fetchone():
                        continue
                    log("upload %s (%d byte)" % (path, st2.st_size))
                    r = subprocess.run(
                        [CLI, "--config", CONFIG, "upload", path, "--no-tui"],
                        capture_output=True, text=True, timeout=3600)
                    if r.returncode == 0:
                        db.execute("INSERT OR REPLACE INTO uploaded VALUES (?,?,?,?)",
                                   (digest, path, st2.st_size, int(time.time())))
                        db.commit()
                        log("selesai %s" % path)
                    else:
                        log("gagal %s rc=%d %s" % (path, r.returncode,
                                                   (r.stdout + r.stderr)[-500:]))
        time.sleep(INTERVAL)


if __name__ == "__main__":
    main()

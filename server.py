#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
NVPizza — kompyuterda ishga tushirish (Vercel'siz). Faqat Python standart kutubxonasi.

    python3 server.py

Sayt:       http://localhost:8080          (telefondan: http://<kompyuter-IP>:8080)
Dashboard:  http://localhost:8080/admin
"""
import os
import socket
import sys
import threading
import time
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ROOT, "api"))
import _core  # noqa: E402

PUBLIC = os.path.join(ROOT, "public")
PORT = int(os.environ.get("PORT", "8080"))


class Handler(SimpleHTTPRequestHandler):
    server_version = "NVPizza/1.0"

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=PUBLIC, **kw)

    def log_message(self, fmt, *args):
        if args and "/api/" in str(args[0]):
            print("[http]", fmt % args)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        if self.path.startswith("/img/"):
            self.send_header("Cache-Control", "public, max-age=86400")
        super().end_headers()

    def _api(self, method):
        parsed = urllib.parse.urlparse(self.path)
        headers = {k.lower(): v for k, v in self.headers.items()}
        body = b""
        if method == "POST":
            n = int(self.headers.get("Content-Length") or 0)
            body = self.rfile.read(min(n, 200_000)) if n else b""
        res = _core.handle(method, parsed.path, parsed.query, headers, body,
                           f"http://{headers.get('host', f'localhost:{PORT}')}")
        self.send_response(res.status)
        for k, v in res.headers.items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(res.body)))
        self.end_headers()
        self.wfile.write(res.body)

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path.startswith("/api/") or path == "/pay/return":
            return self._api("GET")
        if path in ("/admin", "/dashboard"):
            self.path = "/admin.html"
        return super().do_GET()

    def do_POST(self):
        return self._api("POST")


def tg_poll_loop():
    """Kompyuterda Telegram xabarlarini getUpdates orqali tinglaydi (Vercel'da webhook ishlatiladi)."""
    if not _core.BOT_TOKEN:
        return
    me = _core.tg_call("getMe", {})
    print(f"[telegram] Bot ulandi: @{me['result'].get('username')}" if me and me.get("ok")
          else f"[telegram] Bot tokeni ishlamadi: {me}")
    warned = False
    while True:
        res = _core.tg_call("getUpdates", {"offset": _core.STORE.meta("tg_offset") or 0, "timeout": 25}, timeout=35)
        if not res or not res.get("ok"):
            if res and res.get("error_code") == 409 and not warned:
                print("[telegram] Bot webhook orqali Vercel'ga ulangan — kompyuterdagi server botni tinglamaydi "
                      "(buyurtma xabarlari baribir yuboriladi).")
                warned = True
            time.sleep(30 if warned else 5)
            continue
        for upd in res.get("result", []):
            _core.STORE.meta("tg_offset", upd["update_id"] + 1)
            _core.tg_handle_update(upd)


def clic_watch_loop():
    while True:
        time.sleep(30)
        _core.sync_pending()


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return None


def main():
    sys.stdout.reconfigure(line_buffering=True)
    if not _core.ADMIN_PASSWORD:
        print("⚠️  .env da ADMIN_PASSWORD yo'q — dashboard va /admin buyrug'i o'chirilgan")
    threading.Thread(target=tg_poll_loop, daemon=True).start()
    if _core.CLIC_ENABLED:
        threading.Thread(target=clic_watch_loop, daemon=True).start()
        print(f"💳 Click (CLIC) ulangan: {_core.CLIC_URL}")
    srv = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print(f"🍕 NVPizza ishga tushdi:  http://localhost:{PORT}")
    ip = lan_ip()
    if ip:
        print(f"📱 Telefondan (shu Wi-Fi): http://{ip}:{PORT}")
    print(f"📊 Dashboard:              http://localhost:{PORT}/admin")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nTo'xtatildi")


if __name__ == "__main__":
    main()

# -*- coding: utf-8 -*-
"""Vercel serverless funksiyasi: barcha /api/* va /pay/return so'rovlari shu yerga keladi (vercel.json)."""
import os
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _core  # noqa: E402


class handler(BaseHTTPRequestHandler):
    def _run(self, method):
        parsed = urllib.parse.urlparse(self.path)
        params = urllib.parse.parse_qs(parsed.query, keep_blank_values=True)
        # vercel.json rewrite asl yo'lni ?route= orqali beradi
        route = (params.pop("route", [None])[0]) or parsed.path
        query = urllib.parse.urlencode(params, doseq=True)
        headers = {k.lower(): v for k, v in self.headers.items()}
        body = b""
        if method == "POST":
            n = int(self.headers.get("Content-Length") or 0)
            body = self.rfile.read(min(n, 200_000)) if n else b""
        host = headers.get("x-forwarded-host") or headers.get("host", "")
        proto = headers.get("x-forwarded-proto", "https")
        res = _core.handle(method, route, query, headers, body, f"{proto}://{host}")
        self.send_response(res.status)
        for k, v in res.headers.items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(res.body)))
        self.end_headers()
        self.wfile.write(res.body)

    def do_GET(self):
        self._run("GET")

    def do_POST(self):
        self._run("POST")

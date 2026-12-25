"""Versions of the page (its arguments) behind the live server's rules for keeping files. /test/swap?2 puts the second one online,
/test/asked says how many programs of the map page were asked for since the last time."""
import pathlib
import re
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = [None, *map(pathlib.Path, sys.argv[1:])]
KIND = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json",
        ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json"}
now, made, asked = 1, {n: int(time.time()) - 7200 // n for n in range(1, len(ROOT))}, {}


lost, began = [], time.time()


def own():
    """The programs that the page asks for by name."""
    page = (ROOT[now] / "index.html").read_text()
    return ["/" + p.lstrip("/") for p in re.findall(r'<(?:script|link rel="modulepreload")(?: [^<>]*)? (?:src|href)="([^"]+)"', page)]


def b36(n):
    s = ""
    while n:
        n, r = divmod(n, 36)
        s = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + s
    return s


class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_):
        pass

    def give(self, code, body=b"", **h):
        self.send_response(code)
        for k, v in h.items():
            self.send_header(k.replace("_", "-"), v)
        if code != 304:
            self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD" and code != 304:
            self.wfile.write(body)

    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length") or 0))
        self.give(200, b"{}", Content_Type="application/json")

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        global now
        path, _, q = self.path.partition("?")
        if path == "/test/swap":
            now = int(q[0])
            made[now] = int(time.time())
            print(f"---- version {now} is online", flush=True)
            return self.give(200, b"ok", Cache_Control="no-store")
        if path == "/test/asked":
            all_ = own()
            text = f"programs asked for: {sum(p in asked for p in all_)} of {len(all_)} (new {sum(asked.get(p) == 200 for p in all_)}, unchanged {sum(asked.get(p) == 304 for p in all_)})" + (f", missing: {lost}" if lost else "")
            lost.clear()
            asked.clear()
            return self.give(200, text.encode(), Content_Type="text/plain", Cache_Control="no-store")
        if path.startswith(("/live/", "/now/", "/api/")):
            return self.give(404, b"{}", Cache_Control="no-store")
        f = ROOT[now] / (path.strip("/") or "index.html")
        if not f.is_file():
            lost.append(path)
            return self.give(404, b"", Cache_Control="no-store")
        b = f.read_bytes()
        tag, long = f'"{b36(made[now])}{b36(len(b))}"', path.startswith(("/vendor/", "/fonts/", "/art/"))
        h = dict(Cache_Control="public, max-age=604800" if long else "no-cache", Etag=tag, Last_Modified=time.strftime("%a, %d %b %Y %H:%M:%S GMT", time.gmtime(made[now])), Vary="Accept-Encoding")
        inm = self.headers.get("If-None-Match")
        same = inm == tag
        asked[path] = 304 if same else 200
        if path == "/":
            print(f"          {time.time() - began:6.1f} s  the page: {asked[path]}{'' if self.headers.get('Sec-Fetch-Dest') != 'empty' else ', the page asks for itself'}", flush=True)
        if same:
            return self.give(304, **h)
        self.give(200, b, Content_Type=KIND.get(f.suffix, "application/octet-stream"), **h)


class S(ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, *_):
        pass


S(("127.0.0.1", 8161), H).serve_forever()

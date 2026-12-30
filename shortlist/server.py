"""Small same-origin HTTP interface. Only loopback clients can reach the service."""

import json
import sqlite3
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .domain import Problem
from .storage import command, initialize, read

WEB = Path(__file__).with_name("web")
ASSETS = {
    "/": ("index.html", "text/html"),
    "/app.css": ("app.css", "text/css"),
    "/app.js": ("app.js", "text/javascript"),
    "/logic.mjs": ("logic.mjs", "text/javascript"),
    "/art.mjs": ("art.mjs", "text/javascript"),
    "/mark.svg": ("mark.svg", "image/svg+xml"),
}
MAX_BODY = 48 * 1024 * 1024  # full backup envelope, including 500 long listings
POLICY = (
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; "
    "connect-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'none'"
)


class LocalServer(ThreadingHTTPServer):
    def __init__(self, port: int, data_dir: Path):
        self.databases = {name: data_dir / f"{name}.sqlite3" for name in ("demo", "personal")}
        for name, path in self.databases.items():
            initialize(path, demo=name == "demo")
        super().__init__(("127.0.0.1", port), Handler)


class Handler(BaseHTTPRequestHandler):
    server: LocalServer
    server_version = "ShortlistLab"
    sys_version = ""
    timeout = 15

    def log_message(self, fmt, *args):
        # Avoid putting queries, links, user notes or other request data in logs.
        pass

    def send(self, status, data, mime="application/json", *, download=False):
        body = data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Content-Security-Policy", POLICY)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Referrer-Policy", "no-referrer")
        if download:
            self.send_header("Content-Disposition", 'attachment; filename="shortlist-backup.json"')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.handle_request(write=False)

    def do_POST(self):
        self.handle_request(write=True)

    def handle_request(self, *, write):
        try:
            path = self.path.partition("?")[0]
            self.check_source(write, static=not write and path in ASSETS)
            if path in ASSETS and not write:
                filename, mime = ASSETS[path]
                self.send(HTTPStatus.OK, (WEB / filename).read_bytes(), mime)
                return
            parts = path.split("/")
            if len(parts) != 4 or parts[1] != "api" or parts[2] not in self.server.databases:
                raise Problem("Not found.", status=404)
            db, resource = self.server.databases[parts[2]], parts[3]
            if resource == "state" and not write:
                self.send(HTTPStatus.OK, read(db))
            elif resource == "backup" and not write:
                self.send(HTTPStatus.OK, read(db, backup=True), download=True)
            elif resource == "command" and write:
                self.send(HTTPStatus.OK, command(db, self.body()))
            else:
                raise Problem("Not found.", status=404)
        except Problem as exc:
            self.send(exc.status, {"error": str(exc), "duplicate": exc.duplicate})
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            return
        except (sqlite3.Error, OSError):
            self.send(500, {"error": "Storage was unavailable. Check disk space and file access."})

    def check_source(self, write, *, static):
        host = self.headers.get("Host")
        port = self.server.server_port
        if host not in (f"127.0.0.1:{port}", f"localhost:{port}"):
            raise Problem("Only local requests are permitted.", status=403)
        # Browser extensions can mark a direct top-level navigation as cross-site.
        # Static assets contain no user data. API reads and writes stay same-origin.
        if static:
            return
        if self.headers.get("Sec-Fetch-Site") not in (None, "none", "same-origin"):
            raise Problem("Open the app directly on this computer.", status=403)
        origin = self.headers.get("Origin")
        if (write or origin is not None) and origin != f"http://{host}":
            raise Problem("A same-origin request is required.", status=403)

    def body(self):
        if self.headers.get_content_type() != "application/json":
            raise Problem("Expected JSON.", status=415)
        if "Transfer-Encoding" in self.headers or len(self.headers.get_all("Content-Length", [])) != 1:
            raise Problem("Content-Length required.", status=411)
        try:
            size = int(self.headers["Content-Length"])
        except ValueError:
            raise Problem("Invalid request length.", status=400) from None
        if not 1 <= size <= MAX_BODY:
            raise Problem("Body empty or too large.", status=413)
        try:
            return json.loads(self.rfile.read(size).decode("utf-8"))
        except (ValueError, RecursionError):
            raise Problem("Invalid JSON.", status=400) from None

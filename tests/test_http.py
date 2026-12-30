import http.client
import json
import tempfile
import threading
import unittest
from pathlib import Path

from shortlist.server import ASSETS, LocalServer


class HttpTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        work = tempfile.TemporaryDirectory()
        cls.addClassCleanup(work.cleanup)
        server = LocalServer(0, Path(work.name))
        cls.addClassCleanup(server.server_close)
        cls.port = server.server_port
        cls.origin = f"http://127.0.0.1:{cls.port}"
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        cls.addClassCleanup(thread.join)
        cls.addClassCleanup(server.shutdown)

    def request(self, path, body=None, **headers):
        client = http.client.HTTPConnection("127.0.0.1", self.port, timeout=8)
        try:
            client.request("GET" if body is None else "POST", path, body, headers)
            response = client.getresponse()
            payload = response.read()
            self.assertIn("no-store", response.headers["Cache-Control"])
            self.assertIn("frame-ancestors 'none'", response.headers["Content-Security-Policy"])
            self.assertEqual(response.headers["X-Content-Type-Options"], "nosniff")
            return response.status, payload
        finally:
            client.close()

    def test_static_navigation_is_allowed_without_leaking_api_data(self):
        browser = {"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "navigate"}
        for asset in ASSETS:
            status, body = self.request(asset, **browser)
            self.assertEqual(status, 200, asset)
            self.assertTrue(body)
        for path in ("/api/demo/state", "/api/personal/state", "/api/demo/backup"):
            self.assertEqual(self.request(path, **browser)[0], 403)

    def test_unknown_paths_or_wrong_host(self):
        for path in ("/foo", "/api/missing/state", "/api/demo/missing"):
            self.assertEqual(self.request(path)[0], 404)
        self.assertEqual(self.request("/", Host="example.invalid")[0], 403)

    def test_write_requires_origin_and_json(self):
        path = "/api/demo/command"
        self.assertEqual(self.request(path, "{}")[0], 403)
        self.assertEqual(self.request(path, "{}", Origin="https://example.invalid")[0], 403)
        self.assertEqual(self.request(path, "{}", Origin=self.origin)[0], 415)
        headers = {"Content-Type": "application/json", "Origin": self.origin}
        self.assertEqual(self.request(path, "malformed", **headers)[0], 400)
        self.assertEqual(self.request(path, "{}", **headers)[0], 409)

    def test_save_and_export_are_isolated_by_workspace(self):
        path = "/api/personal/"
        data = json.dumps({"revision": 0, "action": "save", "role": {"title": "One", "company": "Two"}})
        headers = {"Content-Type": "application/json", "Origin": self.origin}
        status, payload = self.request(path + "command", data, **headers)
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(payload)["revision"], 1)
        self.assertEqual(self.request(path + "command", data, **headers)[0], 409)
        backup = json.loads(self.request(path + "backup")[1])
        self.assertEqual(len(backup["roles"]), 1)
        self.assertEqual(backup["roles"][0]["title"], "One")
        self.assertNotIn("match", backup["roles"][0])
        self.assertGreater(len(json.loads(self.request("/api/demo/state")[1])["roles"]), 1)

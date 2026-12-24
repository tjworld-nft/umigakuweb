#!/usr/bin/env python3
"""Offline tests for contact/tap.php: python3 .agents/tests/test_tap.py

No HTTP server, no network. Each case runs PHP CLI with synthetic request
globals (JSON on stdin) and an isolated UMIGAKU_TAP_DIR temp folder.
"""

import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from datetime import datetime, timedelta, timezone

ROOT = Path(__file__).resolve().parents[2]
PHP = shutil.which("php")
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1"
HARNESS = r"""<?php
$r = json_decode(stream_get_contents(STDIN), true);
$_SERVER = array_merge($_SERVER, $r['server']);
$_POST = $r['post'];
$_GET = []; $_COOKIE = [];
register_shutdown_function(function () { echo "\n__STATUS__" . http_response_code(); });
require $argv[1];
"""


@unittest.skipUnless(PHP, "php CLI is required")
class TapTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="umigaku-tap-test-")
        self.root = Path(self.tmp.name)
        self.store = self.root / "store"
        self.harness = self.root / "h.php"
        self.harness.write_text(HARNESS)

    def tearDown(self):
        self.tmp.cleanup()

    def call(self, post=None, method="POST", origin="https://miura-diving.com", ua=UA, referer=None, extra=None):
        server = {"REQUEST_METHOD": method, "HTTP_HOST": "miura-diving.com", "HTTPS": "on",
                  "REMOTE_ADDR": "198.51.100.77", "REQUEST_URI": "/contact/tap.php"}
        if origin is not None:
            server["HTTP_ORIGIN"] = origin
        if referer is not None:
            server["HTTP_REFERER"] = referer
        if ua is not None:
            server["HTTP_USER_AGENT"] = ua
        server.update(extra or {})
        env = dict(os.environ, UMIGAKU_TAP_DIR=str(self.store))
        res = subprocess.run([PHP, "-d", "display_errors=0", str(self.harness), str(ROOT / "contact/tap.php")],
                             input=json.dumps({"server": server, "post": post or {}}),
                             text=True, capture_output=True, env=env, timeout=20)
        self.assertIn("__STATUS__", res.stdout, res.stderr)
        body, status = res.stdout.rsplit("__STATUS__", 1)
        self.assertEqual(body.strip(), "", "tap.php must not print a body")
        return int(status)

    def rows(self):
        files = list(self.store.glob("tap-*.csv")) if self.store.exists() else []
        out = []
        for f in files:
            out += [line for line in f.read_text().splitlines() if line]
        return out

    def test_allowed_kind_is_saved_without_ip_or_ua(self):
        self.assertEqual(self.call({"k": "line", "p": "/license/"}), 204)
        rows = self.rows()
        self.assertEqual(len(rows), 1)
        today = datetime.now(timezone(timedelta(hours=9))).strftime("%Y-%m-%d")
        self.assertEqual(rows[0], f"{today},line,/license/")
        raw = "".join(f.read_text() for f in self.store.glob("*"))
        self.assertNotIn("198.51.100.77", raw)
        self.assertNotIn("iPhone", raw)
        month = datetime.now(timezone(timedelta(hours=9))).strftime("%Y-%m")
        self.assertTrue((self.store / f"tap-{month}.csv").exists())

    def test_every_kind(self):
        kinds = ["line", "tel", "appstore", "form_open", "form_sent", "ask_open", "ask_line", "ask_form", "shiori", "shiori_share", "shiori_card"]
        for k in kinds:
            self.assertEqual(self.call({"k": k, "p": "/"}), 204)
        self.assertEqual([r.split(",")[1] for r in self.rows()], kinds)

    def test_unknown_kind_is_ignored(self):
        for k in ["", "LINE", "line,x", "pageview", "line\n2026-01-01,line,/"]:
            self.assertEqual(self.call({"k": k, "p": "/"}), 204)
        self.assertEqual(self.rows(), [])

    def test_path_is_cleaned(self):
        cases = {"/contact/?from=x&email=a@b": "/contact/", "/a/b#top": "/a/b",
                 "javascript:alert(1)": "-", "/x,y": "-", "/../etc": "-",
                 "/" + "a" * 120: "-", "/日本語/": "-", "/ok_page-1/": "/ok_page-1/"}
        for given, want in cases.items():
            self.call({"k": "tel", "p": given})
        self.assertEqual([r.split(",", 2)[2] for r in self.rows()], list(cases.values()))
        for r in self.rows():
            self.assertEqual(r.count(","), 2)

    def test_get_and_others_are_405(self):
        for m in ["GET", "HEAD", "PUT"]:
            self.assertEqual(self.call({"k": "line", "p": "/"}, method=m), 405)
        self.assertEqual(self.rows(), [])

    def test_other_origin_is_rejected(self):
        self.assertEqual(self.call({"k": "line", "p": "/"}, origin="https://evil.example"), 403)
        self.assertEqual(self.call({"k": "line", "p": "/"}, origin="https://miura-diving.com.evil.example"), 403)
        self.assertEqual(self.call({"k": "line", "p": "/"}, origin=None), 403)
        self.assertEqual(self.call({"k": "line", "p": "/"}, origin=None, referer="https://evil.example/x"), 403)
        self.assertEqual(self.call({"k": "line", "p": "/"}, extra={"HTTP_SEC_FETCH_SITE": "cross-site"}), 403)
        self.assertEqual(self.rows(), [])
        # Referer from our site is accepted when Origin is missing
        self.assertEqual(self.call({"k": "line", "p": "/"}, origin=None, referer="https://miura-diving.com/license/"), 204)
        self.assertEqual(len(self.rows()), 1)

    def test_bots_are_not_counted(self):
        for ua in ["Googlebot/2.1", "Mozilla/5.0 (compatible; bingbot/2.0)", "curl/8.4", "HeadlessChrome/120",
                   "python-requests/2.31", "facebookexternalhit/1.1", "", None]:
            self.assertEqual(self.call({"k": "line", "p": "/"}, ua=ua), 204)
        self.assertEqual(self.rows(), [])

    def test_size_cap(self):
        self.store.mkdir()
        month = datetime.now(timezone(timedelta(hours=9))).strftime("%Y-%m")
        big = self.store / f"tap-{month}.csv"
        big.write_text("x" * 5242880)
        self.assertEqual(self.call({"k": "line", "p": "/"}), 204)
        self.assertEqual(big.stat().st_size, 5242880)

    def test_unwritable_store_still_204(self):
        self.store.write_text("not a directory")
        self.assertEqual(self.call({"k": "line", "p": "/"}), 204)


if __name__ == "__main__":
    unittest.main(verbosity=2)

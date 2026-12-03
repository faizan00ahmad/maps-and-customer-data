"""Tiny local helper for collecting exact Google Maps pins from the browser.

GET  /queries   -> [[client_id, "search text"], ...]  for clients found on Google Maps, minus ones already collected
POST /result    -> one JSON result from the page, appended to google_pins.jsonl
Allows cross-origin calls from https://www.google.com (CORS + Private Network Access headers).
Only listens on 127.0.0.1.

Run: python pin_collector.py
"""
import json
import os
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pandas as pd

OUT = "google_pins.jsonl"


def build_queries():
    web = json.load(open("web_results.json", encoding="utf-8"))
    df = pd.read_excel("clients_updated_side_by_side.xlsx", sheet_name="Old vs Updated", dtype=str).fillna("")
    rows = {str(int(r["Client ID"])): r for _, r in df.iterrows()}
    done = set()
    if os.path.exists(OUT):
        for line in open(OUT, encoding="utf-8"):
            try:
                done.add(str(json.loads(line)["id"]))
            except Exception:
                pass
    out = []
    for cid, w in web.items():
        if w.get("status") != "found" or cid in done:
            continue
        url = w.get("source_url", "") or ""
        if "/maps/search/" in url:
            q = urllib.parse.unquote_plus(url.split("/maps/search/", 1)[1].split("/")[0].split("?")[0])
        elif url == "google maps" and cid in rows:
            r = rows[cid]
            q = f'{r["Updated Name"] or r["Customer Name"]} {r["Updated Town"] or r["Town"]}'.strip()
        else:
            continue
        out.append([int(cid), q])
    return out


class H(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "https://www.google.com")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        body = json.dumps(build_queries(), ensure_ascii=False).encode() if self.path.startswith("/queries") else b"{}"
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        data = json.loads(self.rfile.read(n) or b"{}")
        if isinstance(data, dict) and "id" in data:
            with open(OUT, "a", encoding="utf-8") as f:
                f.write(json.dumps(data, ensure_ascii=False) + "\n")
        self.send_response(204)
        self._cors()
        self.end_headers()

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    print("queries:", len(build_queries()), flush=True)
    ThreadingHTTPServer(("127.0.0.1", 8799), H).serve_forever()

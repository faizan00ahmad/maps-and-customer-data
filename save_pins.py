"""Merge pin rows copied from the Google Maps tab into google_pins.jsonl (newer rows win).

Usage: python save_pins.py rows.json   where rows.json = [[id, kind, lat, lng, name], ...]
"""
import json
import os
import sys

OUT = "google_pins.jsonl"
have = {}
if os.path.exists(OUT):
    for line in open(OUT, encoding="utf-8"):
        g = json.loads(line)
        have[g["id"]] = g
for cid, kind, lat, lng, name in json.load(open(sys.argv[1], encoding="utf-8")):
    have[cid] = {"id": cid, "kind": kind.rstrip("*"), "lat": lat, "lng": lng, "name": name}
with open(OUT, "w", encoding="utf-8") as f:
    for g in have.values():
        f.write(json.dumps(g, ensure_ascii=False) + "\n")
print("pins on file:", len(have), "with coordinates:", sum(g["lat"] is not None for g in have.values()))

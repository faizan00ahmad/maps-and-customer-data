"""Geocode client addresses with OpenStreetMap Nominatim (free, 1 request/second, results cached).

Reads  clients_updated_side_by_side.xlsx (read only)
Writes geocode_cache.json   {query: result or null}      - every query ever sent, so reruns are free
       geocode_osm.json     {client_id: {lat, lng, level, query, label}}

Levels: landmark (a named building/POI the address mentions), street (a road), area (colony/mohalla).
A hit only counts if it lies within 40 km of the client's town. City-only hits are ignored
(they are no better than the town centre we already use).

Run: python geocode_addresses.py      (safe to stop and rerun; it resumes from the cache)
"""
import json
import math
import os
import re
import sys
import time
import urllib.parse
import urllib.request

import pandas as pd

sys.stdout.reconfigure(encoding="utf-8")


def _town_centres():
    """Read the CITY table from build_discovery_data.py without running that script."""
    import ast
    tree = ast.parse(open("build_discovery_data.py", encoding="utf-8").read())
    for node in tree.body:
        if isinstance(node, ast.Assign) and getattr(node.targets[0], "id", "") == "CITY":
            return ast.literal_eval(node.value)
    raise SystemExit("CITY table not found")


CITY = _town_centres()

UA = "client-discovery-geocoder/1.0 (internal sales tool)"
CACHE_F, OUT_F = "geocode_cache.json", "geocode_osm.json"
cache = json.load(open(CACHE_F, encoding="utf-8")) if os.path.exists(CACHE_F) else {}

TYPO = [(r"\bmutlan\b", "Multan"), (r"\bmuzffargarh\b", "Muzaffargarh"), (r"\bnishter\b", "Nishtar"), (r"\bdgk\b", "Dera Ghazi Khan"),
        (r"\bdg khan\b", "Dera Ghazi Khan"), (r"\brd\b", "Road"), (r"\bopp\.?\b", ""), (r"\bnear\b", ""), (r"\bshop\s*#?\s*\d+\b", "")]


def clean(s):
    s = re.sub(r"\([^)]*\)", " ", s or "")
    for a, b in TYPO:
        s = re.sub(a, b, s, flags=re.I)
    s = re.sub(r"\s*[;+/]\s*.*$", "", s)  # keep the first of several branches
    return re.sub(r"\s+", " ", s).strip(" ,.-")


def lookup(q):
    if q in cache:
        return cache[q]
    p = {"q": q, "format": "jsonv2", "limit": 1, "countrycodes": "pk", "accept-language": "en"}
    req = urllib.request.Request("https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(p), headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            r = json.load(urllib.request.urlopen(req, timeout=25))
            break
        except Exception as e:  # network hiccup or 429: back off
            print("  retry", attempt + 1, e)
            time.sleep(5 * (attempt + 1))
    else:
        return None  # not cached, so a later run tries again
    time.sleep(1.1)
    hit = r[0] if r else None
    cache[q] = {"lat": float(hit["lat"]), "lng": float(hit["lon"]), "cat": hit["category"], "type": hit["type"],
                "atype": hit.get("addresstype", ""), "label": hit["display_name"][:120]} if hit else None
    return cache[q]


def level(h):
    if h["cat"] == "place" and h["type"] in ("city", "town", "county", "state", "district", "municipality"):
        return None
    if h["atype"] in ("city", "town", "county", "state", "district", "municipality", "province"):
        return None
    if h["cat"] == "highway" and h["type"] not in ("bus_stop",):
        return "street"
    if h["cat"] == "place" or h["atype"] in ("suburb", "neighbourhood", "quarter", "village", "hamlet", "residential"):
        return "area"
    return "landmark"


def km(a, b):
    R, r = 6371, math.pi / 180
    h = math.sin((b[0] - a[0]) * r / 2) ** 2 + math.cos(a[0] * r) * math.cos(b[0] * r) * math.sin((b[1] - a[1]) * r / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


df = pd.read_excel("clients_updated_side_by_side.xlsx", sheet_name="Old vs Updated", dtype=str).fillna("")
results = json.load(open(OUT_F, encoding="utf-8")) if os.path.exists(OUT_F) else {}
todo = []
for _, r in df.iterrows():
    town = (r["Updated Town"] or r["Town"]).strip()
    if town not in CITY or town in ("Saudi Arabia", "UAE", "Bahrain", "USA"):
        continue
    texts = [clean(r["Updated Address"]), clean(r["Address"]), clean(r["Branches"])]
    cands = []
    for t in texts:
        if not t or t.lower() in (town.lower(), "multan", "pakistan"):
            continue
        parts = [p.strip() for p in t.split(",") if p.strip() and p.strip().lower() != town.lower()]
        for i in range(len(parts)):  # full address first, then drop leading parts (shop / plaza names)
            q = ", ".join(parts[i:] + [town])
            if len(q) > len(town) + 3 and q not in cands:
                cands.append(q)
    if cands:
        todo.append((str(int(r["Client ID"])), town, cands[:4]))

print(f"{len(todo)} clients have address text; {sum(1 for t in todo if t[0] in results)} already done", flush=True)
for n, (cid, town, cands) in enumerate(todo, 1):
    if cid in results:
        continue
    found = None
    for q in cands:
        h = lookup(q)
        if h and level(h) and km(CITY[town], (h["lat"], h["lng"])) <= 40:
            found = {"lat": round(h["lat"], 6), "lng": round(h["lng"], 6), "level": level(h), "query": q, "label": h["label"]}
            break
    results[cid] = found
    if n % 20 == 0:
        json.dump(cache, open(CACHE_F, "w", encoding="utf-8"), ensure_ascii=False)
        json.dump(results, open(OUT_F, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
        hits = sum(1 for v in results.values() if v)
        print(f"{n}/{len(todo)}  located {hits}", flush=True)
json.dump(cache, open(CACHE_F, "w", encoding="utf-8"), ensure_ascii=False)
json.dump(results, open(OUT_F, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
from collections import Counter  # noqa: E402
print("done:", Counter((v or {}).get("level", "not found") for v in results.values()))

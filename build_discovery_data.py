"""Pre-process the client workbook for the Client Discovery app.

Input : clients_updated_side_by_side.xlsx   (read only, never modified)
Output: clients_discovery_dataset.xlsx       (a DUPLICATE of the input with new columns added)
        discovery-app/public/data/clients.json  (clean static JSON the web app loads)

Added per client:
  Deployed Software     main software family from the products the client actually bought
  Recommended Software  from the business category (spec rules; data-driven fallback)
  Business Model        Single Outlet / Chain / Wholesale / Hybrid
  Latitude, Longitude   approximate; Multan clients are placed by area keyword (Gulgasht, Cantt, ...)
  Geo Precision         area / city / default (no location given)

Run:  python build_discovery_data.py
"""
import hashlib
import json
import math
import os
import re
import shutil
from collections import Counter, defaultdict

import pandas as pd
from openpyxl import load_workbook
from openpyxl.styles import Font, PatternFill, Alignment

SRC = "clients_updated_side_by_side.xlsx"
DUP = "clients_discovery_dataset.xlsx"
JSON_OUT = os.path.join("discovery-app", "public", "data", "clients.json")

# ------------------------------------------------------------------ software
# Product names as they appear in the "All Products" column -> software family.
PRODUCT_FAMILY = [
    (r"businesssolutions-rt|bsretail", "BSRT"),
    (r"storemanager", "Store Manager"),
    (r"resturantmanager|restaurantmanager|hotelmanager", "RMS"),
    (r"pharmamanager", "Pharmacy ERP"),
    (r"bsstandard", "BS Standard"),
    (r"businesssolutions-(ai-)?enterprise|businesssolutions-dotnet", "BS Enterprise"),
    (r"fuelstationmanager", "Fuel Station Manager"),
    (r"hmis", "HMIS"),
    (r"labiz", "Labiz"),
    (r"propertymanager", "Property Manager"),
    (r"agrimanager|ginningmanager", "Agri Manager"),
    (r"bookshopmanager|quillmanager", "Bookshop Manager"),
    (r"erpweb", "ERP Web"),
    (r"saloonmanager|beautysaloon|fitnesssuite|tailormanager", "Salon & Services"),
    (r"bsautodealer", "Auto Dealer"),
    (r"accountantgold|financial manager|businesssolutions-ai-simple", "Accounting"),
]


def families(products):
    out = []
    for p in re.split(r",\s*", products or ""):
        k = re.sub(r"[\s.]", "", p.lower())
        for pat, fam in PRODUCT_FAMILY:
            if re.search(pat, k):
                if fam not in out:
                    out.append(fam)
                break
    return out


# Short business-type labels used by the questionnaire (from the Standard Category).
TYPE_LABEL = {
    "Retail & Supermarket": "Retail & Mart",
    "Restaurant, Hotel & Food": "Restaurant & Food",
    "Pharmacy & Medical Store": "Pharmacy",
    "Trading & Distribution": "Distribution & Trading",
    "Hospital, Clinic & Lab": "Hospital & Lab",
    "Agriculture & Veterinary": "Agriculture",
    "Manufacturing & Industry": "Manufacturing",
    "Fuel & Lubricants": "Fuel Station",
    "Real Estate & Construction": "Real Estate",
    "Education": "Education",
    "Other / Services": "Services",
    "": "Other",
}
# The four rules from the brief; the rest are filled from what similar clients actually run.
SPEC_RECOMMEND = {
    "Retail & Mart": ["BSRT", "Store Manager"],
    "Restaurant & Food": ["RMS"],
    "Pharmacy": ["Pharmacy ERP"],
    "Distribution & Trading": ["BS Standard", "BS Enterprise"],
}

# ------------------------------------------------------------------ geography
CITY = {
    "Multan": (30.1968, 71.4782), "Lahore": (31.5204, 74.3587), "Karachi": (24.8607, 67.0011),
    "Islamabad": (33.6844, 73.0479), "Dera Ghazi Khan": (30.0459, 70.6403), "Khanewal": (30.3017, 71.9321),
    "Kot Addu": (30.4699, 70.9661), "Layyah": (30.9693, 70.9428), "Muzaffargarh": (30.0703, 71.1933),
    "Bahawalpur": (29.3956, 71.6836), "Jahanian": (30.0333, 71.8167), "Dunyapur": (29.8030, 71.7430),
    "Shujabad": (29.8770, 71.2930), "Jatoi": (29.5170, 70.8440), "Vehari": (30.0452, 72.3489),
    "Burewala": (30.1667, 72.6500), "Lodhran": (29.5333, 71.6333), "Mailsi": (29.8000, 72.1667),
    "Sahiwal": (30.6682, 73.1114), "Faisalabad": (31.4504, 73.1350), "Samundri": (31.0639, 72.9500),
    "Kabirwala": (30.4000, 71.8667), "Mian Channu": (30.4400, 72.3500), "Jalalpur Pirwala": (29.5050, 71.2220),
    "Rahim Yar Khan": (28.4202, 70.2952), "Sadiqabad": (28.3091, 70.1307), "Khanpur": (28.6450, 70.6567),
    "Ahmedpur East": (29.1430, 71.2590), "Hasilpur": (29.6967, 72.5450), "Haroonabad": (29.6100, 73.1360),
    "Bahawalnagar": (29.9987, 73.2536), "Yazman": (29.1200, 71.7440), "Chichawatni": (30.5300, 72.6917),
    "Okara": (30.8100, 73.4500), "Renala Khurd": (30.8790, 73.5980), "Pakpattan": (30.3436, 73.3860),
    "Arifwala": (30.2906, 73.0657), "Abdul Hakeem": (30.5520, 72.1270), "Tulamba": (30.5250, 72.2400),
    "Kahror Pakka": (29.6200, 71.9170), "Karor Lal Esan": (31.2250, 70.9510), "Taunsa Sharif": (30.7047, 70.6500),
    "Jampur": (29.6420, 70.5950), "Alipur": (29.3800, 70.9110), "Khan Garh": (29.9167, 71.1667),
    "Rohillanwali": (29.7650, 71.0670), "Shehr Sultan": (29.5770, 71.0230), "Chowk Azam": (30.9670, 71.2130),
    "Chowk Sarwar Shaheed": (30.5500, 71.2000), "Chowk Serwar Shaheed": (30.5500, 71.2000),
    "Mianwali": (32.5839, 71.5370), "Sargodha": (32.0836, 72.6711), "Jhang": (31.2681, 72.3181),
    "Gujranwala": (32.1877, 74.1945), "Sialkot": (32.4945, 74.5229), "Daska": (32.3240, 74.3500),
    "Sheikhupura": (31.7167, 73.9850), "Gujar Khan": (33.2533, 73.3044), "Peshawar": (34.0151, 71.5249),
    "Swabi": (34.1200, 72.4700), "Quetta": (30.1798, 66.9750), "Loralai": (30.3705, 68.5980),
    "Hyderabad": (25.3960, 68.3578), "Badin": (24.6560, 68.8370), "Thatta": (24.7470, 67.9240),
    "Dera Ismail Khan": (31.8320, 70.9010), "Bagh": (33.9800, 73.7700), "Tandlianwala": (31.0330, 73.1330),
    "Tibba Sultan Pur": (29.9900, 72.5300), "Tibba Sultanpur": (29.9900, 72.5300), "Uch Sharif": (29.2350, 71.0700),
    "Qasba Gujrat": (30.3700, 70.9600), "Kot Sultan": (30.7700, 70.9300), "Pir Mahal": (30.7670, 72.4330),
    "Bhakkar": (31.6250, 71.0650), "Rajanpur": (29.1040, 70.3300), "Fort Munro": (29.9900, 69.9700),
    "Garh Maharaja": (30.8330, 71.9050), "Harnoli": (32.2800, 71.5500), "Kot Chutta": (29.8740, 70.6530),
    "Dhanot": (29.5900, 71.7400), "Kallar Wali": (29.9000, 70.9300), "Adda Lar": (30.0000, 71.4200),
    "Piplan": (32.2900, 71.3600), "Kacha Khuh": (30.4300, 72.0800), "Sanawan": (30.3600, 71.0500),
    "Budhla Sant": (30.2000, 71.6200), "Basti Malook": (30.0600, 71.7000), "Kumrat Valley": (35.5300, 72.2200),
    "Qadirpur Raan": (30.2900, 71.6300), "Samejabad": (30.1800, 71.5000),
    # foreign clients
    "Saudi Arabia": (24.7136, 46.6753), "UAE": (25.4052, 55.5136), "Bahrain": (26.2285, 50.5860), "USA": (38.9, -77.03),
}
# Multan localities (approximate centres). Matched against address / branch / name / notes text.
MULTAN_AREA = [
    ("Gulgasht", (30.2205, 71.4795), r"gulgasht|gulgashat|gulgusht"),
    ("Bosan Road", (30.2330, 71.4830), r"bosan"),
    ("Cantt / Saddar", (30.1880, 71.4430), r"\bcantt|saddar|sadar"),
    ("Nishtar Road", (30.2040, 71.4560), r"nisht[ae]r"),
    ("Hussain Agahi", (30.1985, 71.4765), r"hussain ?agahi"),
    ("Bohar Gate", (30.1955, 71.4745), r"bohar gate"),
    ("Daulat Gate", (30.2000, 71.4800), r"daulat gate|dolat gate"),
    ("Haram Gate", (30.1940, 71.4790), r"haram gate"),
    ("Chowk Kumharan", (30.1925, 71.4830), r"kumharan"),
    ("Ghanta Ghar", (30.1975, 71.4717), r"ghanta ghar|clock tower|kutchery|kachehri"),
    ("Vehari Road", (30.1990, 71.5050), r"vehari r"),
    ("Khanewal Road", (30.2150, 71.5000), r"khanewal r"),
    ("Northern Bypass", (30.2720, 71.4900), r"northern bypass"),
    ("Southern Bypass", (30.1450, 71.4500), r"southern bypass"),
    ("DHA Multan", (30.2650, 71.5350), r"\bdha\b"),
    ("Shalimar Colony", (30.2150, 71.4950), r"shalimar"),
    ("New Multan", (30.2150, 71.4400), r"new multan"),
    ("Mumtazabad", (30.1700, 71.4950), r"mumtazabad"),
    ("Shujabad Road", (30.1600, 71.4900), r"shuja ?abad r"),
    ("Model Town", (30.2350, 71.4700), r"model town"),
    ("Garden Town", (30.2250, 71.4650), r"garden town"),
    ("Wapda Town", (30.2600, 71.5000), r"wapda town"),
    ("Royal Orchard", (30.2760, 71.4680), r"royal orchard"),
    ("Buch Villas", (30.2670, 71.4890), r"buch"),
    ("Qasim Bela", (30.1820, 71.4300), r"qasim bel"),
    ("Abdali Road", (30.2000, 71.4600), r"abdali"),
    ("Industrial Estate", (30.1700, 71.5450), r"industrial estate"),
    ("Sher Shah Road", (30.2450, 71.4250), r"sher ?shah"),
    ("MDA Road", (30.2050, 71.4700), r"\bmda\b"),
    ("Masoom Shah Road", (30.1900, 71.4900), r"masoom shah"),
    ("Double Phatak", (30.1880, 71.4780), r"double phatak"),
    ("Ghalla Mandi", (30.1950, 71.4690), r"ghall?a mandi"),
    ("Mall of Multan", (30.2160, 71.4960), r"mall of multan"),
    ("Chungi No. 9", (30.2080, 71.4640), r"chungi"),
    ("Tariq Road", (30.2180, 71.4630), r"tariq r"),
    ("Askari Colony", (30.1850, 71.4350), r"askari"),
    ("Mattital Road", (30.2300, 71.5300), r"mattital|matital"),
    ("LMQ Road", (30.2000, 71.4500), r"\blmq\b"),
]
AREA_TOWNS = {"Askari Colony": "Askari Colony", "Nishter Road": "Nishtar Road", "New Shalimar Colony": "Shalimar Colony",
              "MPS Road": "Multan", "Choori Saray Bazaar": "Hussain Agahi", "Basti Jahangirabad": "Multan",
              "Sher Shah Interchange M4": "Sher Shah Road"}


def jitter(key, lat, lng, radius_km):
    """Deterministic scatter so pins of one city don't sit on top of each other."""
    h = hashlib.md5(str(key).encode()).digest()
    ang = h[0] / 255 * 2 * math.pi
    r = radius_km * math.sqrt(h[1] / 255)
    return (round(lat + (r / 111) * math.cos(ang), 5),
            round(lng + (r / (111 * math.cos(math.radians(lat)))) * math.sin(ang), 5))


def locate(r):
    town = r["Updated Town"] or r["Town"]
    country = r["Updated Country"] or r["Country"]
    text = " ".join([r["Updated Address"], r["Address"], r["Branches"], r["Customer Name"], r["Search Notes"]]).lower()
    if town in AREA_TOWNS:
        area = AREA_TOWNS[town]
        hit = next((a for a in MULTAN_AREA if a[0] == area), None)
        if hit:
            return "Multan", hit[0], jitter(r["Client ID"], *hit[1], 0.5), "area"
        town = "Multan"
    if country in ("Saudi Arabia", "UAE", "Bahrain", "USA"):
        return country, "", jitter(r["Client ID"], *CITY[country], 3), "city"
    if town == "Multan" or (not town and "multan" in text):
        for name, ll, pat in MULTAN_AREA:
            if re.search(pat, text):
                return "Multan", name, jitter(r["Client ID"], *ll, 0.5), "area"
        return "Multan", "", jitter(r["Client ID"], *CITY["Multan"], 3.2), "city"
    if town in CITY:
        return town, "", jitter(r["Client ID"], *CITY[town], 1.2), "city"
    # no location at all -> head-office city, flagged
    return town or "", "", jitter(r["Client ID"], *CITY["Multan"], 4.5), "default"


def business_model(r, cat_label):
    blob = " ".join([r["Updated Business Nature"], r["Updated Business Type"], r["Business Nature"],
                     r["Business Type"], r["Customer Name"]]).lower()
    count = r["Updated Branch Count"]
    n = int(re.sub(r"\D", "", count) or 0)
    if re.search(r"retail.*(wholesale|trading)|(wholesale|trading).*retail|retail \+ wholesale|trading & retail|production & trading", blob):
        return "Hybrid"
    if n >= 2 or "+" in count or re.search(r"\bchain\b|\bgroup\b|branches", blob):
        return "Chain"
    if cat_label == "Distribution & Trading" or re.search(r"wholesal|distribut|\btrad(er|ing)\b|dealer|commission", blob):
        return "Wholesale"
    return "Single Outlet"


# ------------------------------------------------------------------ exact pins
def _km(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


_STOP = {"the", "and", "of", "pvt", "ltd", "co", "company", "multan", "store", "pharmacy", "traders", "&", "-"}


def _tokens(s):
    return {t for t in re.findall(r"[a-z0-9]+", (s or "").lower()) if t not in _STOP and len(t) > 1}


def _name_ok(found, *names):
    f = _tokens(found)
    for n in names:
        t = _tokens(n)
        if t and f and len(t & f) / min(len(t), len(f)) >= 0.5:
            return True
    return False


def load_exact_pins():
    """Google Maps pins (google_pins.jsonl) first, then OpenStreetMap street/landmark hits (geocode_osm.json)."""
    pins = {}
    if os.path.exists("geocode_osm.json"):
        for cid, v in json.load(open("geocode_osm.json", encoding="utf-8")).items():
            if v and v.get("level") in ("street", "landmark"):
                pins[int(cid)] = (v["lat"], v["lng"], "street", "OpenStreetMap")
    if os.path.exists("google_pins.jsonl"):
        for line in open("google_pins.jsonl", encoding="utf-8"):
            try:
                g = json.loads(line)
            except ValueError:
                continue
            if g.get("lat") is None:
                continue
            pins.setdefault(("g", int(g["id"])), g)
    return pins


EXACT = load_exact_pins()


def exact_for(r, city, near):
    """Validated exact coordinates for one client, or None."""
    cid = int(r["Client ID"])
    g = EXACT.get(("g", cid))
    if g:
        ok_place = _km(near, (g["lat"], g["lng"])) <= 40
        names = (r["Customer Name"], r["Updated Name"])
        if ok_place and (g["kind"] == "place" or _name_ok(g.get("name"), *names)):
            return g["lat"], g["lng"], "exact", "Google Maps"
    o = EXACT.get(cid)
    if o and _km(near, o[:2]) <= 40:
        return o
    return None


def nearest_area(lat, lng):
    best = min(MULTAN_AREA, key=lambda a: _km(a[1], (lat, lng)))
    return best[0] if _km(best[1], (lat, lng)) <= 2.0 else ""


# ------------------------------------------------------------------ build
df = pd.read_excel(SRC, sheet_name="Old vs Updated", dtype=str).fillna("")
df = df.apply(lambda s: s.str.strip())

rows = []
for _, r in df.iterrows():
    cat = r["Standard Category"]
    label = TYPE_LABEL.get(cat, "Other")
    fams = families(r["All Products"])
    city, area, (lat, lng), precision = locate(r)
    near = CITY.get(city) or CITY["Multan"]
    hit = exact_for(r, city, near) if precision != "default" or city else exact_for(r, city, CITY["Multan"])
    if hit:
        lat, lng, precision = round(hit[0], 6), round(hit[1], 6), hit[2]
        if city == "Multan" and not area:
            area = nearest_area(lat, lng)
    rows.append(dict(r=r, label=label, fams=fams, city=city, area=area, lat=lat, lng=lng, precision=precision))

# clients sharing one exact point (same building, duplicate rows) get a ~20 m nudge so each pin stays clickable
_seen = Counter()
for x in rows:
    if x["precision"] in ("exact", "street"):
        k = (x["lat"], x["lng"])
        if _seen[k]:
            x["lat"], x["lng"] = jitter(x["r"]["Client ID"], x["lat"], x["lng"], 0.02 * _seen[k])
        _seen[k] += 1

# data-driven recommendation for categories the brief does not cover
fam_by_label = defaultdict(Counter)
for x in rows:
    for f in x["fams"]:
        fam_by_label[x["label"]][f] += 1
RECOMMEND = dict(SPEC_RECOMMEND)
for label, cnt in fam_by_label.items():
    if label not in RECOMMEND:
        top = [f for f, _ in cnt.most_common(2)]
        RECOMMEND[label] = top or ["BS Standard"]
RECOMMEND.setdefault("Other", ["BS Standard"])

clients = []
for x in rows:
    r = x["r"]
    rec = RECOMMEND.get(x["label"], ["BS Standard"])
    model = business_model(r, x["label"])
    name = r["Customer Name"]
    clients.append({
        "id": int(r["Client ID"]),
        "name": re.sub(r"^\d+\s*-\s*", "", name).strip(" .`") or name,
        "onlineName": r["Updated Name"],
        "type": x["label"],
        "category": r["Standard Category"] or "Other",
        "nature": r["Updated Business Nature"] or r["Business Nature"],
        "model": model,
        "city": x["city"], "area": x["area"],
        "address": r["Updated Address"] or r["Address"],
        "country": r["Updated Country"] or r["Country"] or "Pakistan",
        "deployed": x["fams"],
        "products": r["All Products"],
        "recommended": rec,
        "status": r["Status"],
        "online": r["Online Status"],
        "rating": float(r["Google Rating"]) if r["Google Rating"] else None,
        "lat": x["lat"], "lng": x["lng"], "geo": x["precision"],
    })
    x["out"] = (" / ".join(x["fams"]), " / ".join(rec), model, x["lat"], x["lng"],
                {"exact": "Exact (Google Maps)", "street": "Street (OpenStreetMap)", "area": "Area (approx.)", "city": "City centre (approx.)", "default": "No location - placed at Multan"}[x["precision"]],
                x["area"])

# ---- duplicate the workbook and add the new columns to the copy
shutil.copyfile(SRC, DUP)
wb = load_workbook(DUP)
ws = wb["Old vs Updated"]
new_cols = ["Deployed Software", "Recommended Software", "Business Model", "Latitude", "Longitude", "Geo Precision", "Multan Area"]
start = ws.max_column + 1
head_fill = PatternFill("solid", fgColor="7030A0")
for j, name in enumerate(new_cols):
    c = ws.cell(1, start + j, name)
    c.font, c.fill = Font(bold=True, color="FFFFFF"), head_fill
    c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
    ws.column_dimensions[c.column_letter].width = 24 if j < 3 else 14
id_col = [c.value for c in ws[1]].index("Client ID") + 1
by_id = {int(x["r"]["Client ID"]): x["out"] for x in rows}
for i in range(2, ws.max_row + 1):
    vals = by_id.get(int(ws.cell(i, id_col).value))
    for j, v in enumerate(vals):
        ws.cell(i, start + j, v)
ws.auto_filter.ref = ws.dimensions
if "Legend" in wb.sheetnames:
    lg = wb["Legend"]
    n = lg.max_row + 1
    lg.cell(n, 1, "Purple header").fill = head_fill
    lg.cell(n, 1).font = Font(color="FFFFFF")
    lg.cell(n, 2, "Added for the Client Discovery app: software, business model and approximate map coordinates")
rec_ws = wb.create_sheet("Software Map")
rec_ws.append(["Business Type", "Recommended Software", "Clients", "Most deployed (actual)"])
cnt_label = Counter(x["label"] for x in rows)
for label, rec in sorted(RECOMMEND.items(), key=lambda kv: -cnt_label.get(kv[0], 0)):
    rec_ws.append([label, " / ".join(rec), cnt_label.get(label, 0),
                   ", ".join(f"{f} ({n})" for f, n in fam_by_label[label].most_common(3))])
for c in rec_ws[1]:
    c.font, c.fill = Font(bold=True, color="FFFFFF"), head_fill
for col, w in zip("ABCD", (26, 32, 10, 60)):
    rec_ws.column_dimensions[col].width = w
wb.save(DUP)

# ---- static JSON for the web app
os.makedirs(os.path.dirname(JSON_OUT), exist_ok=True)
meta = {
    "generated_from": SRC,
    "count": len(clients),
    "recommend": RECOMMEND,
    "types": [l for l, _ in cnt_label.most_common()],
    "software": [f for f, _ in Counter(f for x in rows for f in x["fams"]).most_common()],
    "cities": [c for c, _ in Counter(c["city"] for c in clients if c["city"]).most_common()],
    "areas": [a for a, _ in Counter(c["area"] for c in clients if c["area"]).most_common()],
    "cityCenters": {k: v for k, v in CITY.items()},
    "areaCenters": {n: ll for n, ll, _ in MULTAN_AREA},
}
with open(JSON_OUT, "w", encoding="utf-8") as f:
    json.dump({"meta": meta, "clients": clients}, f, ensure_ascii=False, separators=(",", ":"))

print("clients:", len(clients))
print("geo precision:", Counter(c["geo"] for c in clients))
print("business model:", Counter(c["model"] for c in clients))
print("recommend:", json.dumps(RECOMMEND))
print("multan areas matched:", sum(1 for c in clients if c["area"]))
print("wrote", DUP, "and", JSON_OUT, os.path.getsize(JSON_OUT) // 1024, "KB")

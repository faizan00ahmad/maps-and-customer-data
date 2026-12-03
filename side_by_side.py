"""Build clients_updated_side_by_side.xlsx: each original column followed by its cleaned
'Updated' column. Reads the original CSV, enrichment_state.csv and web_results.json.
Never touches clients_enriched.xlsx.

Processing:
  * Online notes are parsed into name / rating / reviews / phone / open-closed / address fragment.
  * Towns and countries are normalised to one spelling (Muzffargarh -> Muzaffargarh, DG Khan -> Dera Ghazi Khan).
  * Business type/nature spellings are unified, and every client gets one Standard Category.
  * Branches are split into a count and the branch address.
  * Phones are normalised to 03XX-XXXXXXX / 0XX-XXXXXXXX.
  * Each Updated cell is coloured: green = new info, yellow = changed / corrected, orange = inferred (not seen online).
"""
import json
import re
from collections import Counter
from difflib import SequenceMatcher

import pandas as pd
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

OUT = "clients_updated_side_by_side.xlsx"
EMPTY = {"", "not set", "nan", "none", "123", "col", "-", "n/a"}

# ---------------------------------------------------------------- load
df = pd.read_csv("customers_original.csv", skiprows=2, encoding="utf-8-sig", dtype=str).fillna("")
df = df.apply(lambda s: s.str.strip())
df.insert(0, "client_id", range(1, len(df) + 1))
st = pd.read_csv("enrichment_state.csv", encoding="utf-8-sig", dtype=str).fillna("")
st["client_id"] = st["client_id"].astype(int)
web = json.load(open("web_results.json", encoding="utf-8"))
m = df.merge(st, on="client_id", how="left").fillna("")


def blank(v):
    return str(v).strip().lower() in EMPTY


def val(v):
    return "" if blank(v) else str(v).strip()


# ---------------------------------------------------------------- towns / countries
TOWN_ALIAS = {
    "muzffargarh": "Muzaffargarh", "dg khan": "Dera Ghazi Khan", "d.g. khan": "Dera Ghazi Khan",
    "d g khan": "Dera Ghazi Khan", "bahawal pur": "Bahawalpur", "chicha watni": "Chichawatni",
    "dunya pur": "Dunyapur", "haroon abad": "Haroonabad", "hasil pur": "Hasilpur", "khan pur": "Khanpur",
    "okara city": "Okara", "jalalpur pir wala": "Jalalpur Pirwala", "rohillan wali": "Rohillanwali",
    "samundari": "Samundri", "ali pur": "Alipur", "ahmed pur east": "Ahmedpur East",
    "tandlian wali": "Tandlianwala", "taunsa": "Taunsa Sharif", "mutlan": "Multan", "dha multan": "Multan",
    "multan (southern bypass)": "Multan", "khangarh": "Khan Garh", "dera ismail khan": "Dera Ismail Khan",
    "rahim yar khan area": "Rahim Yar Khan", "dokota (mailsi)": "Mailsi", "fazilpur (jampur area)": "Jampur",
    "bwp": "Bahawalpur", "d.i. khan": "Dera Ismail Khan",
}
FOREIGN = {"ksa": "Saudi Arabia", "kingdom of saudia arabia": "Saudi Arabia", "united arab emrates": "UAE",
           "uae": "UAE", "bahrain": "Bahrain", "usa": "USA", "ajman free zone, uae": "UAE"}
COUNTRY_ALIAS = {"ksa": "Saudi Arabia", "uae": "UAE", "pakistan": "Pakistan", "bahrain": "Bahrain"}


def canon_town(t):
    t = val(t).strip(" .")
    if not t:
        return ""
    k = t.lower()
    if k in TOWN_ALIAS:
        return TOWN_ALIAS[k]
    if k in FOREIGN:
        return ""
    return t if not t.isupper() else t.title()


KNOWN_TOWNS = {canon_town(t) for t in df["Town"]} | {canon_town(t) for t in st["Town_found"]
                                                     if "," not in t and len(t) < 25}
KNOWN_TOWNS |= set(TOWN_ALIAS.values()) | {"Multan", "Lahore", "Karachi", "Islamabad", "Sahiwal", "Vehari",
                                           "Shujabad", "Jatoi", "Qadirpur Raan", "Tulamba", "Uch Sharif"}
KNOWN_TOWNS.discard("")
TOWN_LOOKUP = sorted(KNOWN_TOWNS | set(TOWN_ALIAS), key=len, reverse=True)


def town_from_text(text):
    """Find a known town inside a free-text location (last match wins: 'X Rd, Gulgasht, Multan')."""
    if not text:
        return ""
    low = text.lower()
    best, pos = "", -1
    for t in TOWN_LOOKUP:
        for mt in re.finditer(r"\b" + re.escape(t.lower()) + r"\b", low):
            if mt.start() > pos:
                best, pos = t, mt.start()
    return canon_town(best) if best else ""


# ---------------------------------------------------------------- business type / nature
SPELL = [(r"\bresturant\b", "Restaurant"), (r"\bhopitality\b", "Hospitality"), (r"\bwolesale\b", "Wholesale"),
         (r"\bresidentional\b", "Residential"), (r"\bandriod\b", "Android"), (r"\bsaloon\b", "Salon"),
         (r"\bmadrassa\b", "Madrasa"), (r"\bpharmacy \+grocery\b", "Pharmacy & Grocery")]


def tidy_label(s):
    s = val(s).strip(" .")
    if not s:
        return ""
    for pat, rep in SPELL:
        s = re.sub(pat, rep, s, flags=re.I)
    s = re.sub(r"\s+", " ", s)
    return s[0].upper() + s[1:]


# one spelling per label (case-insensitive) = the most frequent form
_forms = Counter()
for col in ["Business type", "Business nature"]:
    _forms.update(tidy_label(x) for x in df[col])
for col in ["Business type_found", "Business nature_found"]:
    _forms.update(tidy_label(x) for x in st[col])
for v in web.values():
    _forms.update(tidy_label(v.get(k, "")) for k in ("business_type", "business_nature"))
CANON = {}
for form, n in _forms.most_common():
    CANON.setdefault(form.lower(), form)


def label(s):
    t = tidy_label(s)
    return CANON.get(t.lower(), t)


CATEGORIES = [
    ("Fuel & Lubricants", r"fuel|petrol|filling station|\bpso\b|shell|caltex|total|oil change|lubricant|\blpg\b|gas cylinder"),
    ("Agriculture & Veterinary", r"agri|agro|fertili[sz]er|pesticide|seed|\bfarm|poultry|veterinar|livestock|\bfeed\b|feed manuf|dairy|hatchery|nursery"),
    ("Pharmacy & Medical Store", r"pharma|medical store|drug store|chemist|homoeo|homeo|medicine"),
    ("Hospital, Clinic & Lab", r"hospital|clinic|medical cent|medical complex|\blab\b|laborator|pathology|diagnos|health|dental|\bmri\b|eye cent|lasik|hijama"),
    ("Education", r"school|college|universit|madras|education|academy|institute"),
    ("Real Estate & Construction", r"real estate|property|housing|builder|construction|developer|residential colony|contractor|architect|precast"),
    ("Manufacturing & Industry", r"manufactur|production|\bmills?\b|factory|industr|\bplant\b|packaging|plastic|\bpvc\b|casting|brick|crushing"),
    ("Restaurant, Hotel & Food", r"restaurant|\bcafe|food|pizza|bbq|barbecue|hotel|karahi|biryani|cater|banquet|marriage|sweets|baker|ice cream|tikka|hospitality|coffee|resort|marquee"),
    ("Trading & Distribution", r"trad|distribut|wholesal|import|export|dealer|commission|warehouse|supplier"),
    ("Retail & Supermarket", r"mart|store|super|grocery|karyana|retail|shop|mall|hyper|general|boutique|outlet|cash & carry"),
]


def category(*texts):
    blob = " ".join(t for t in texts if t).lower()
    for name, pat in CATEGORIES:
        if re.search(pat, blob):
            return name
    return "Other / Services" if blob.strip() else ""


# ---------------------------------------------------------------- names, phones, notes
def clean_name(n):
    n = val(n)
    n = re.sub(r"^\d+\s*-\s*", "", n)             # "319-Sheikh & Sons" -> "Sheikh & Sons"
    n = re.sub(r"[`'\".,;:\-\s]+$", "", n)
    return re.sub(r"\s+", " ", n).strip()


def norm_tokens(s):
    s = re.sub(r"\b(pvt|ltd|limited|co|the|and|&|of|m/s|private)\b", " ", s.lower())
    return [t for t in re.findall(r"[a-z0-9]+", s) if len(t) > 1]


def name_match(a, b):
    if not a or not b:
        return None
    ta, tb = norm_tokens(a), norm_tokens(b)
    if not ta or not tb:
        return None
    seq = SequenceMatcher(None, " ".join(ta), " ".join(tb)).ratio()
    overlap = len(set(ta) & set(tb)) / min(len(set(ta)), len(set(tb)))
    return round(100 * max(seq, overlap))


def norm_phone(p):
    d = re.sub(r"\D", "", p or "")
    if d.startswith("92"):
        d = "0" + d[2:]
    if len(d) == 11 and d.startswith("03"):
        return f"{d[:4]}-{d[4:]}"
    if len(d) >= 9 and d.startswith("0"):          # landline 061-4589444
        area = 3 if d[1:3] in ("61", "62", "64", "65", "66", "67", "68", "21", "42", "51", "41", "55") else 4
        return f"{d[:area]}-{d[area:]}"
    return p.strip() if p else ""


ADDR_WORDS = (r"\b(estate|rd|road|block|chowk|bazar|bazaar|colony|town|plaza|market|shop|mouza|moza|near|opp|"
              r"floor|street|st|gate|mandi|bypass|chak|sector|phase|plot|mall|n-5|g\.?t\.?|park|chungi|hwy|"
              r"highway|adda|stop|tower|arcade|centre|center)\b")
META = (r"not listed|not on maps|not confirmed|type from name|listings?\b|verify|open 24h|nothing searchable|"
        r"person name|no match|facebook|linkedin|instagram|found in|^in\b|site office|^google$|^maps$")
BUSINESS_WORDS = ("|".join(p for _, p in CATEGORIES) + r"|traders|company|group|sons|brothers|enterprise|"
                  r"corporation|services|agency|kitchen|foundation|clinic|lab|physio|electr|telecom|communication|"
                  r"mobile|garments|clothing|motors|autos?|\.com|\.pk")
RATING = re.compile(r"(\d\.\d)\s*\(([\d,]+)\)")
PHONE = re.compile(r"\+92[\d\s-]{8,14}\d")
PLUS_CODE = re.compile(r"\b(?=[23456789CFGHJMPQRVWX+]*\d)(?=[23456789CFGHJMPQRVWX+]*[A-Z])[23456789CFGHJMPQRVWX]{4}(\+[23456789CFGHJMPQRVWX]{2,3})?\b")
CUT = re.compile(r"[,;]?\s+(is a\b|is known|known\b|corporate office|founded|per record|operates|related\b|- 24 hours|24 hours).*$", re.I)


def split_name_addr(text, customer):
    """Decide whether a note fragment is a business name, an address, or neither."""
    t = PLUS_CODE.sub("", PHONE.sub("", text))
    t = re.sub(r"^(temporarily closed\s*-\s*|duplicate of client \d+\s*-\s*)", "", t.strip(), flags=re.I)
    t = re.sub(r"^(closest|closest match|match|single place match|maps resolves to|resolves to|listed as|found as)\s*:?\s*",
               "", t, flags=re.I)
    t = re.sub(r"\s+-\s+(name variant|location unverified).*$|\s\d\.\d$", "", t, flags=re.I)
    t = CUT.sub("", t)
    t = re.split(r"[;(]", t)[0]
    t = re.sub(r"\s+", " ", t).strip(" -;,.")
    if not t or re.search(META, t, re.I):
        return "", ""
    head, _, tail = t.partition(",")
    head, tail = head.strip(), tail.strip()
    sim = name_match(head, customer) or 0
    head_addr = bool(re.search(ADDR_WORDS, head, re.I) or re.match(r"^\d", head))
    if head_addr and sim < 70:                  # "Mouza Tataypur", "Industrial Estate Multan"
        return "", t
    place_like = re.search(r"(pur|abad|nagar|kot|garh|stand)$|^inside", head, re.I)
    if (sim < 40 or place_like) and not re.search(BUSINESS_WORDS, head, re.I):   # bare place names: "Gol Bagh", "Tanki Mor"
        return "", t
    if len(head) > 60:
        return "", ""
    return head, tail if re.search(ADDR_WORDS, tail, re.I) else ""


def parse_notes(notes, customer):
    """-> dict(name, rating, reviews, phone, closed, addr, review_flag)."""
    out = dict(name="", rating="", reviews="", phone="", closed=False, addr="", review_flag="")
    n = notes or ""
    if re.search(r"permanently closed", n, re.I):
        out["closed"] = True
    if re.search(r"temporarily closed", n, re.I):
        out["review_flag"] = "Temporarily closed on Google"
    elif re.search(r"verify|closest|2 listings|several|resolves to|duplicate of|unverified|variant", n, re.I):
        out["review_flag"] = "Several / unclear matches online"
    ph = PHONE.search(n)
    if ph:
        out["phone"] = norm_phone(ph.group())
    n = re.sub(r"^(google maps|google|bing|maps|website)\s*:\s*", "", n, flags=re.I)
    n = re.sub(r"\s*-?\s*permanently closed( on maps)?\s*-?\s*", " ", n, flags=re.I).strip(" -;,")
    r = RATING.search(n)
    if r:
        out["rating"], out["reviews"] = r.group(1), r.group(2).replace(",", "")
        n = n[:r.start()]
    out["name"], out["addr"] = split_name_addr(n, customer)
    return out


def parse_branches(b):
    """web 'branches' holds either a count ('2+') or the branch address(es)."""
    b = val(b)
    if not b:
        return "", ""
    if re.fullmatch(r"\d+\+?", b):
        return b, ""
    parts = [p for p in re.split(r";|\s\+\s", b) if p.strip()]
    return (str(len(parts)) if len(parts) > 1 else "1"), b


def source_label(url, method):
    u = (url or "").lower()
    if "google.com/maps" in u or u == "google maps":
        return "Online - Google Maps"
    if "google.com/search" in u or "bing.com" in u:
        return "Online - Web search"
    if "facebook" in u:
        return "Online - Facebook"
    if u.startswith("http"):
        return "Online - Company website"
    if u:
        return "Online - other"
    if method.startswith("inferred"):
        return "Inferred from " + method.split(":", 1)[1].replace("+", " & ")
    return "Original data only"


# ---------------------------------------------------------------- build rows
rows, marks = [], []          # marks[i][col] = 'new' | 'changed' | 'inferred'
for _, r in m.iterrows():
    w = web.get(str(r.client_id), {})
    found = w.get("status") == "found"
    src = source_label((w.get("source_url", "") or "online") if found else "", r["method"])
    inferred = src.startswith("Inferred")
    cust = clean_name(r["Customer name"]) or clean_name(r["Customer"])
    p = parse_notes(w.get("notes", ""), cust) if found else parse_notes("", cust)

    # location
    web_loc = val(w.get("town", "")) if found else ""
    br_count, br_addr = parse_branches(w.get("branches", "")) if found else ("", "")
    addr_candidates = [x for x in (web_loc if "," in web_loc else "", br_addr, p["addr"]) if x]
    upd_addr = addr_candidates[0] if addr_candidates else ""
    upd_town = (town_from_text(web_loc) or town_from_text(upd_addr) or canon_town(web_loc if "," not in web_loc else "")
                or town_from_text(r["Town_found"]) or canon_town(r["Town_found"]) or canon_town(r["Town"]))
    orig_town_key = val(r["Town"]).lower()
    orig_country = COUNTRY_ALIAS.get(val(r["Country"]).lower(), val(r["Country"]))
    if orig_town_key in FOREIGN:
        upd_country = FOREIGN[orig_town_key]
    elif re.search(r"\buae\b", web_loc, re.I):
        upd_country = "UAE"
    elif upd_town or val(r["Country_found"]):
        upd_country = COUNTRY_ALIAS.get(val(r["Country_found"]).lower(), "") or orig_country or "Pakistan"
    else:
        upd_country = orig_country
    if br_addr and not br_count:
        br_count = "1"

    upd_type = label(w.get("business_type") if found else "") or label(r["Business type_found"]) or label(r["Business type"])
    upd_nature = label(w.get("business_nature") if found else "") or label(r["Business nature_found"]) or label(r["Business nature"])
    online_status = "Permanently closed" if p["closed"] else ("Open / listed" if found else "")
    match = name_match(p["name"], cust)

    review = []
    if p["review_flag"]:
        review.append(p["review_flag"])
    if match is not None and match < 50:
        review.append(f"Online name differs ({match}%)")
    if found and r["confidence"] == "Low":
        review.append("Low confidence")
    if p["closed"]:
        review.append("Closed on Google")

    row = {
        "Client ID": r.client_id,
        "Customer Name": r["Customer name"],
        "Updated Name": p["name"],
        "Name Match %": match if match is not None else "",
        "Business Type": r["Business type"],
        "Updated Business Type": upd_type,
        "Business Nature": r["Business nature"],
        "Updated Business Nature": upd_nature,
        "Standard Category": category(upd_nature, upd_type, val(r["Business nature"]), val(r["Business type"])),
        "Country": r["Country"],
        "Updated Country": upd_country,
        "Town": r["Town"],
        "Updated Town": upd_town,
        "Branches": r["Branches"],
        "Updated Branch Count": br_count,
        "Address": r["Address"],
        "Updated Address": upd_addr,
        "Phone": r["Phone"],
        "Updated Phone": norm_phone(r["Phone"]) if val(r["Phone"]) and not p["phone"] else p["phone"],
        "Status": r["Status"],
        "Online Status": online_status,
        "Google Rating": float(p["rating"]) if p["rating"] else "",
        "Google Reviews": int(p["reviews"]) if p["reviews"] else "",
        "Products": r["Products"],
        "All Products": r["All products"],
        "Contact": r["Contact"],
        "Email": r["Email"],
        "First Invoice": r["First invoice"],
        "Last Invoice": r["Last invoice"],
        "Data Source": src,
        "Confidence": r["confidence"] if (found or inferred) else "",
        "Needs Review": "; ".join(review),
        "Source Link": w.get("source_url", "") if found and str(w.get("source_url", "")).startswith("http") else "",
        "Search Notes": w.get("notes", ""),
    }

    # colour marks + list of what changed
    pairs = {"Updated Name": "Customer Name", "Updated Business Type": "Business Type",
             "Updated Business Nature": "Business Nature", "Updated Country": "Country", "Updated Town": "Town",
             "Updated Branch Count": None, "Updated Address": "Address", "Updated Phone": "Phone"}
    mk, changed = {}, []
    for ucol, ocol in pairs.items():
        u = str(row[ucol]).strip()
        if not u:
            continue
        o = val(row[ocol]) if ocol else ""
        if ucol == "Updated Name":
            o = cust
        if o and u.lower() == o.lower():
            continue
        if inferred and ucol in ("Updated Business Type", "Updated Business Nature", "Updated Town", "Updated Country") and not found:
            mk[ucol] = "inferred" if not o else "changed"
        else:
            mk[ucol] = "new" if not o else "changed"
        changed.append(ucol.replace("Updated ", ""))
    if online_status:
        mk["Online Status"] = "closed" if p["closed"] else "new"
    row["Fields Updated"] = ", ".join(changed)
    rows.append(row)
    marks.append(mk)

out = pd.DataFrame(rows)
order = [c for c in out.columns if c not in ("Fields Updated",)]
order.insert(order.index("Data Source"), "Fields Updated")
out = out[order]

# ---------------------------------------------------------------- write
FILL = {
    "head_old": PatternFill("solid", fgColor="D9D9D9"), "head_new": PatternFill("solid", fgColor="2F75B5"),
    "head_info": PatternFill("solid", fgColor="FFE699"),
    "new": PatternFill("solid", fgColor="C6EFCE"), "changed": PatternFill("solid", fgColor="FFEB9C"),
    "inferred": PatternFill("solid", fgColor="F8CBAD"), "closed": PatternFill("solid", fgColor="FF9999"),
    "review": PatternFill("solid", fgColor="FCE4D6"),
}
UPDATED = [c for c in out.columns if c.startswith("Updated")] + ["Online Status"]
INFO = ["Name Match %", "Standard Category", "Google Rating", "Google Reviews", "Fields Updated",
        "Data Source", "Confidence", "Needs Review", "Source Link", "Search Notes"]
WIDTH = {"Client ID": 8, "Customer Name": 32, "Updated Name": 32, "Name Match %": 9, "Updated Address": 38,
         "Address": 24, "Search Notes": 45, "Needs Review": 30, "Fields Updated": 30, "Source Link": 30,
         "Products": 30, "All Products": 30, "Standard Category": 24, "Google Rating": 9, "Google Reviews": 9,
         "Data Source": 24}
thin = Border(bottom=Side(style="thin", color="BFBFBF"))

with pd.ExcelWriter(OUT, engine="openpyxl") as xw:
    out.to_excel(xw, sheet_name="Old vs Updated", index=False)
    ws = xw.sheets["Old vs Updated"]
    cols = list(out.columns)
    for i, c in enumerate(cols, 1):
        h = ws.cell(1, i)
        h.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
        if c in UPDATED:
            h.fill, h.font = FILL["head_new"], Font(bold=True, color="FFFFFF")
        elif c in INFO:
            h.fill, h.font = FILL["head_info"], Font(bold=True)
        else:
            h.fill, h.font = FILL["head_old"], Font(bold=True)
        h.border = thin
        ws.column_dimensions[get_column_letter(i)].width = WIDTH.get(c, 26 if c in UPDATED else 16)
    ci = {c: i for i, c in enumerate(cols, 1)}
    for rr, mk in enumerate(marks, start=2):
        for col, kind in mk.items():
            ws.cell(rr, ci[col]).fill = FILL[kind]
        if out.at[rr - 2, "Needs Review"]:
            ws.cell(rr, ci["Needs Review"]).fill = FILL["review"]
        link = out.at[rr - 2, "Source Link"]
        if link:
            c = ws.cell(rr, ci["Source Link"])
            c.hyperlink, c.font = link, Font(color="0563C1", underline="single")
    ws.freeze_panes = "C2"
    ws.auto_filter.ref = ws.dimensions
    ws.row_dimensions[1].height = 36

    # ---- Summary
    n = len(out)
    online = out["Data Source"].str.startswith("Online")
    summ = [("Total clients", n),
            ("Found online", int(online.sum())),
            ("Inferred from name / product (not seen online)", int(out["Data Source"].str.startswith("Inferred").sum())),
            ("Original data only", int((out["Data Source"] == "Original data only").sum())),
            ("Permanently closed on Google", int((out["Online Status"] == "Permanently closed").sum())),
            ("Rows flagged Needs Review", int((out["Needs Review"] != "").sum())),
            ("", "")]
    summ += [("Filled: " + c, int((out[c].astype(str).str.strip() != "").sum())) for c in UPDATED]
    pd.DataFrame(summ, columns=["Metric", "Count"]).to_excel(xw, sheet_name="Summary", index=False)
    cat = out["Standard Category"].replace("", "Unknown").value_counts().rename_axis("Standard Category").reset_index(name="Clients")
    cat.to_excel(xw, sheet_name="Summary", index=False, startcol=3)
    town = out["Updated Town"].replace("", "Unknown").value_counts().head(30).rename_axis("Town (top 30)").reset_index(name="Clients")
    town.to_excel(xw, sheet_name="Summary", index=False, startcol=6)
    xtab = pd.crosstab(out["Standard Category"].replace("", "Unknown"), out["Status"])
    xtab.to_excel(xw, sheet_name="Summary", startcol=9)
    ss = xw.sheets["Summary"]
    for col, wdt in zip("ABCDEFGHIJKL", (48, 10, 3, 30, 10, 3, 24, 10, 3, 30, 12, 12)):
        ss.column_dimensions[col].width = wdt
    for cell in ss[1]:
        if cell.value:
            cell.font, cell.fill = Font(bold=True, color="FFFFFF"), FILL["head_new"]

    # ---- Legend
    leg = xw.book.create_sheet("Legend")
    legend = [("Colour / column", "Meaning"),
              ("Grey header", "Your original data, unchanged"),
              ("Blue header", "Updated value after cleaning + online search"),
              ("Yellow header", "Extra info to help you judge the update"),
              ("Green cell", "New information - the original was empty / 'Not set'"),
              ("Yellow cell", "Different from the original (corrected spelling or newer online data)"),
              ("Orange cell", "Guessed from the client name / product - NOT confirmed online"),
              ("Red cell", "Business shows as permanently closed on Google"),
              ("No colour", "Same as the original"),
              ("Name Match %", "How closely the online name matches your customer name (below 50% = check it)"),
              ("Standard Category", "One clean category per client, for filtering and the future matching tool"),
              ("Needs Review", "Reason a person should double-check this row"),
              ("Updated Branch Count", "Branches seen online ('2+' = at least two)")]
    for i, (a, b) in enumerate(legend, 1):
        leg.cell(i, 1, a).font = Font(bold=(i == 1))
        leg.cell(i, 2, b).font = Font(bold=(i == 1))
    for i, k in ((5, "new"), (6, "changed"), (7, "inferred"), (8, "closed")):
        leg.cell(i, 1).fill = FILL[k]
    leg.cell(2, 1).fill, leg.cell(3, 1).fill, leg.cell(4, 1).fill = FILL["head_old"], FILL["head_new"], FILL["head_info"]
    leg.cell(3, 1).font = Font(color="FFFFFF")
    leg.column_dimensions["A"].width, leg.column_dimensions["B"].width = 24, 90

print("written", OUT, len(out), "rows,", len(out.columns), "columns")

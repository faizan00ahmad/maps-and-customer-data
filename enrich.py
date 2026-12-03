"""Client data enrichment pipeline.

Stage A (offline): infer Business type / nature / Town / Country from the
products each client uses, keywords in the client name, and the Branches column.
Stage B (web): clients still unknown go into a search queue, worked in batches
of 25 (up to 3 search attempts each). Findings are stored in web_results.json
and merged here. Clients not found after 3 attempts go to the Ask_Manager sheet.

Usage:
    python enrich.py            # rebuild state + workbook
    python enrich.py --next 25  # print the next batch of the web-search queue
"""
import json, re, sys
from pathlib import Path
import pandas as pd
FINAL = "--final" in sys.argv   # finalise: unresolved retries go to Ask_Manager

HERE = Path(__file__).parent
SRC = HERE / "customers_original.csv"
WEB = HERE / "web_results.json"
STATE = HERE / "enrichment_state.csv"
OUT = HERE / "clients_enriched.xlsx"
MISSING = {"", "not set", "null", "no product recorded", "nan"}

# product -> (business type, business nature); only products whose labelled rows
# agree >= ~90% on one type are listed. Generic ERPs (EduBSStandard, Enterprise,
# ERPWeb, AccountantGold, MVC DotNet...) are deliberately absent.
PRODUCT_RULES = {
    "EduPharmaManager": ("Retail Pharmacy", "Retail Pharmacy"),
    "EduFuelStationManager": ("Fuel Station", "Fuel Station"),
    "EduHMIS": ("Hospital", "Hospital"),
    "EduLabiz": ("Laboratory", "Pathology Lab"),
    "EduPropertyManager": ("Real Estate", "Real Estate"),
    "EduQuillManager": ("School & College", "School & College"),
    "EduResturantManager": ("Restaurant", "Resturant"),
    "EduHotelManager": ("Restaurant", "Hotel"),
    "EduStoreManager": ("Retail", "Mart"),
    "EduAgriManager": ("Agri Farm", "Agri Farm"),
    "EduBookshopManager": ("Retail", "Book Shop"),
    "EduSaloonManager": ("Retail", "Saloon"),
    "EduTailorManager": ("Retail", "Tailor"),
    "EduBsAutoDealer": ("Retail", "Auto Dealer"),
    "EduBusinessSolutions-RT": ("Retail", None),
}

# name keyword (regex) -> (type, nature); first match wins
NAME_RULES = [
    (r"pharma(cy|cie)|medical store|medicos?\b|chemist|drug", ("Retail Pharmacy", "Retail Pharmacy")),
    (r"pharma(ceutical)?s? ?(distribut|traders)|distribution", ("Trading", "Distribution")),
    (r"hospital|medical (center|centre|complex)|surgical", ("Hospital", "Hospital")),
    (r"clinic", ("Health Care", "Clinic")),
    (r"\blab(s|oratory)?\b|diagnostic|patholog", ("Laboratory", "Pathology Lab")),
    (r"petroleum|filling station|fuel|\bpso\b|\bshell\b|total parco|\bgo\b petrol", ("Fuel Station", "Fuel Station")),
    (r"restau?rant|resturant|\bcafe\b|caf[eé]|grill|bbq|tikka|karahi|food|biryani|pizza|burger|bakers?\b|bakery|sweets|dhaba|kitchen|caterers?", ("Restaurant", "Resturant")),
    (r"\bhotel\b|guest house|resort", ("Restaurant", "Hotel")),
    (r"super ?store|\bmart\b|super ?market|hyper|departmental|cash ?& ?carry|general store|kiryana|karyana", ("Retail", "Mart")),
    (r"school|college|academy|universit|institute|education", ("School & College", "School & College")),
    (r"builders?|developers?|construction|engineering|contractors?", ("Construction Company", "Construction")),
    (r"estate|housing|city\b|town\b|enclave|colony|properties|property", ("Real Estate", "Real Estate")),
    (r"book ?(shop|store|depot)|stationer", ("Retail", "Book Shop")),
    (r"mobile|communication|electronics|computers?", ("Retail", "Electronics & Mobile")),
    (r"garments?|cloth|fabrics?|textile|boutique|collection", ("Retail", "Garments")),
    (r"motors|autos?\b|auto ?(store|parts)|tyres?", ("Retail", "Auto Dealer")),
    (r"welfare|foundation|trust|ngo|organi[sz]ation", ("NGO", "Non-profit Organization")),
    (r"building material|hardware|sanitary|tiles|marble|cement|steel|iron", ("Retail", "Building Materials")),
    (r"paints?", ("Retail", "Paint & Hardware Store")),
    (r"outfit|menswear|tailor|shawl|lawn", ("Retail", "Garments")),
    (r"bearing|spare|battery|batteries", ("Retail", "Auto Parts")),
    (r"cosmetic|beauty|jewel", ("Retail", "Cosmetics & Jewellery")),
    (r"agro|agri|seeds?|fertili[sz]er|pesticide|crop|farm", ("Agri Farm", "Agri Inputs")),
    (r"flour mill|rice mill|\bmills?\b", ("Production", "Mill")),
    (r"cold storage", ("Cold Storage", "Cold Storage")),
    (r"packages|packaging|printing|press", ("Production", "Packaging & Printing")),
    (r"pipe|factory|manufactur|plastic", ("Production", "Manufacturing")),
    (r"chemicals?", ("Trading", "Chemicals")),
    (r"shoes?|footwear", ("Retail", "Shoe Store")),
    (r"distribut", ("Trading", "Distribution")),
    (r"herbal|dawakhana|unani", ("Production", "Herbal Medicine")),
    (r"toyota|honda|suzuki|kia|hyundai", ("Retail", "Auto Dealer")),
    (r"traders?|trading|enterprises?|industr|corporation|\bco\b\.?|company|sons|brothers|group", ("Trading", None)),
]

CITIES = ["Multan", "Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad", "Bahawalpur",
          "Khanewal", "Vehari", "Burewala", "Sahiwal", "Dera Ghazi Khan", "D.G Khan", "DG Khan",
          "Muzaffargarh", "Lodhran", "Rahim Yar Khan", "Sadiqabad", "Mian Channu", "Kabirwala",
          "Jhang", "Sargodha", "Gujranwala", "Sialkot", "Okara", "Pakpattan", "Layyah", "Bhakkar",
          "Hyderabad", "Peshawar", "Quetta", "Shujabad", "Jalalpur", "Samundri", "Samundari",
          "Hasilpur", "Chishtian", "Bahawalnagar", "Toba Tek Singh", "Gojra", "Mailsi", "Jampur",
          "Rajanpur", "Kot Addu", "Alipur", "Taunsa", "Khanpur", "Liaquatpur", "Ahmedpur"]


def is_missing(v):
    return str(v).strip().lower() in MISSING


def products(row):
    return [p.strip().rstrip(".") for p in str(row["All products"] or row["Products"]).split(",") if p.strip()]


def infer_type(row):
    """Return (type, nature, confidence, evidence) or Nones."""
    prod_hits = [PRODUCT_RULES[p] for p in products(row) if p in PRODUCT_RULES]
    name = f'{row["Customer"]} {row["Customer name"]}'.lower()
    name_hit = next((v for pat, v in NAME_RULES if re.search(pat, name)), None)
    if prod_hits and name_hit and prod_hits[0][0] == name_hit[0]:
        t, n = prod_hits[0]
        return t, n or name_hit[1], "High", "product+name"
    if prod_hits:
        t, n = prod_hits[0]
        return t, n or (name_hit[1] if name_hit else None), "Medium", "product"
    if name_hit:
        return name_hit[0], name_hit[1], "Medium" if name_hit[0] != "Trading" else "Low", "name"
    return None, None, None, None


def town_from(row):
    text = f'{row["Branches"]} {row["Address"]} {row["Customer"]}'
    for c in CITIES:
        if re.search(rf"\b{re.escape(c)}\b", text, re.I):
            return {"Samundari": "Samundri", "D.G Khan": "Dera Ghazi Khan", "DG Khan": "Dera Ghazi Khan"}.get(c, c)
    first = str(row["Branches"]).split(",")[0].strip(" .")
    return first or None


def load():
    df = pd.read_csv(SRC, skiprows=2, encoding="utf-8-sig", dtype=str).fillna("")
    df.insert(0, "client_id", range(1, len(df) + 1))
    return df


def build():
    df = load()
    web = json.loads(WEB.read_text(encoding="utf-8")) if WEB.exists() else {}
    rows, queue = [], []
    for _, r in df.iterrows():
        cid = str(r.client_id)
        out = {"client_id": r.client_id}
        need_type = is_missing(r["Business type"])
        need_nature = is_missing(r["Business nature"])
        t, n, conf, ev = infer_type(r)
        out["Business type_found"] = t if need_type and t else ""
        out["Business nature_found"] = n if need_nature and n else ""
        out["Town_found"] = town_from(r) if is_missing(r["Town"]) else ""
        out["Country_found"] = "Pakistan" if is_missing(r["Country"]) else ""
        out["confidence"] = conf if (out["Business type_found"] or out["Business nature_found"]) else ""
        out["method"] = f"inferred:{ev}" if out["confidence"] else ""
        out["source_url"] = ""
        out["web_found_branches"] = out["web_found_products"] = out["web_notes"] = out["web_category"] = ""
        out["attempts"] = 0
        # still needs the web if type unknown, or only a weak (Low) guess
        needs_web = (need_type and (not t or conf == "Low")) or (need_nature and not n)
        w = web.get(cid)
        if w:
            out["attempts"] = w.get("attempts", 0)
            if w.get("status") == "found":
                for k_src, k_dst in [("business_type", "Business type_found"), ("business_nature", "Business nature_found"),
                                     ("town", "Town_found")]:
                    src_col = {"Business type_found": "Business type", "Business nature_found": "Business nature",
                               "Town_found": "Town"}[k_dst]
                    if w.get(k_src) and is_missing(r[src_col]):   # never overwrite original data
                        out[k_dst] = w[k_src]
                out["web_category"] = f'{w.get("business_type","")} / {w.get("business_nature","")}'.strip(" /")
                out["web_found_branches"] = w.get("branches", "")
                out["web_found_products"] = w.get("products", "")
                out["confidence"] = w.get("confidence", "Medium")
                out["method"] = "web"
                out["source_url"] = w.get("source_url", "")
            out["web_notes"] = w.get("notes", "")
            status = w.get("status")
            base = "inferred" if out["method"].startswith("inferred") else "complete"
            if status == "pending" and not needs_web:
                status = base + " (web: no match)"   # verification-only lookup, data already known
            elif status == "pending":
                if w.get("attempts", 0) >= 3 or FINAL:
                    status = "not_found"
                else:
                    queue.append(r.client_id)
        elif needs_web:
            status = "pending"
            queue.append(r.client_id)
        else:
            status = "inferred" if out["method"] else "complete"
        out["status"] = status
        rows.append(out)
    st = pd.DataFrame(rows)
    st.to_csv(STATE, index=False, encoding="utf-8-sig")
    return df, st, queue


def write_workbook(df, st):
    from openpyxl.styles import PatternFill, Font
    merged = df.merge(st, on="client_id")
    ask = merged[merged.status == "not_found"][["client_id", "Customer", "Customer name", "Branches", "Products",
                                                 "Business type", "Business nature", "Town", "web_notes"]]
    log = []
    if WEB.exists():
        for cid, w in json.loads(WEB.read_text(encoding="utf-8")).items():
            for q in w.get("queries", []):
                log.append({"client_id": int(cid), "query": q, "status": w.get("status"), "notes": w.get("notes", "")})
    summary = st.status.value_counts().rename_axis("status").reset_index(name="clients")
    with pd.ExcelWriter(OUT, engine="openpyxl") as xw:
        summary.to_excel(xw, sheet_name="Summary", index=False)
        merged.to_excel(xw, sheet_name="Enriched", index=False)
        ask.to_excel(xw, sheet_name="Ask_Manager", index=False)
        pd.DataFrame(log or [{"client_id": "", "query": "", "status": "", "notes": ""}]).to_excel(xw, sheet_name="Search_Log", index=False)
        ws = xw.sheets["Enriched"]
        fills = {"High": "C6EFCE", "Medium": "FFEB9C", "Low": "FFC7CE"}
        cols = {c: i + 1 for i, c in enumerate(merged.columns)}
        for i, (_, r) in enumerate(merged.iterrows(), start=2):
            color = fills.get(r.confidence)
            for c in ["Business type_found", "Business nature_found", "Town_found", "Country_found"]:
                if r[c] and color:
                    ws.cell(i, cols[c]).fill = PatternFill("solid", fgColor=color)
        for cell in ws[1]:
            cell.font = Font(bold=True)
        ws.freeze_panes = "C2"


if __name__ == "__main__":
    df, st, queue = build()
    if "--next" in sys.argv:
        n = int(sys.argv[sys.argv.index("--next") + 1])
        sub = df[df.client_id.isin(queue[:n])][["client_id", "Customer name", "Branches", "Products", "Business type", "Business nature"]]
        print(sub.to_csv(index=False))
    else:
        write_workbook(df, st)
        print(st.status.value_counts().to_string())
        print("web queue:", len(queue), "clients =", -(-len(queue) // 25), "batches of 25")

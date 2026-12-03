"""Export clients_updated_side_by_side.xlsx to review_app/clients.json for the HTML review page."""
import json, pandas as pd
d = pd.read_excel("clients_updated_side_by_side.xlsx", sheet_name="Old vs Updated", dtype=str).fillna("")
def s(v): return "" if str(v).strip().lower() in ("", "not set", "nan") else str(v).strip()
out = []
for _, r in d.iterrows():
    out.append({
        "id": int(r["Client ID"]),
        "o": {"name": s(r["Customer Name"]), "type": s(r["Business Type"]), "nature": s(r["Business Nature"]),
              "country": s(r["Country"]), "town": s(r["Town"]), "branches": s(r["Branches"]),
              "address": s(r["Address"]), "phone": s(r["Phone"])},
        "s": {"name": s(r["Updated Name"]), "type": s(r["Updated Business Type"]), "nature": s(r["Updated Business Nature"]),
              "country": s(r["Updated Country"]), "town": s(r["Updated Town"]), "branches": s(r["Updated Branch Count"]),
              "address": s(r["Updated Address"]), "phone": s(r["Updated Phone"])},
        "cat": s(r["Standard Category"]), "status": s(r["Status"]), "online": s(r["Online Status"]),
        "rating": s(r["Google Rating"]), "reviews": s(r["Google Reviews"]), "match": s(r["Name Match %"]),
        "products": s(r["Products"]), "contact": s(r["Contact"]), "email": s(r["Email"]),
        "first": s(r["First Invoice"])[:10], "last": s(r["Last Invoice"])[:10],
        "src": s(r["Data Source"]), "conf": s(r["Confidence"]), "review": s(r["Needs Review"]),
        "link": s(r["Source Link"]) if s(r["Source Link"]).startswith("https://") else "", "notes": s(r["Search Notes"]),
    })
with open("review_app/clients.json", "w", encoding="utf-8") as f:
    f.write("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in out) + "\n]\n")
print(len(out))

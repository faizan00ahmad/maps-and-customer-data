"""Append Maps findings: each stdin line is  cid|query|status|type|nature|town|branches|confidence|source|notes
status: f=found, m=miss (attempt counted), x=not_found (skip, no searchable info)."""
import json, sys
p="web_results.json"; r=json.load(open(p,encoding="utf-8"))
for line in sys.stdin:
    if not line.strip(): continue
    f=(line.rstrip("\n").split("|")+[""]*10)[:10]
    cid,q,st,t,n,town,br,conf,src,notes=[x.strip() for x in f]
    e=r.setdefault(cid,{"queries":[],"attempts":0,"status":"pending"})
    if st=="x": e.update(status="not_found",notes=notes); continue
    e["queries"].append("MAPS: "+q); e["attempts"]+=1; e["notes"]=notes
    if st=="f":
        e.update(status="found",business_type=t,business_nature=n,town=town,branches=br,confidence=conf or "Medium",
                 source_url=src or "https://www.google.com/maps/search/"+q.replace(" ","+"))
json.dump(r,open(p,"w",encoding="utf-8"),indent=1,ensure_ascii=False)
print("saved",len(r))

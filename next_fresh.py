import pandas as pd, json, sys
n=int(sys.argv[1]) if len(sys.argv)>1 else 25
st=pd.read_csv("enrichment_state.csv"); df=pd.read_csv("customers_original.csv",skiprows=2,encoding="utf-8-sig",dtype=str).fillna("")
df.insert(0,"client_id",range(1,len(df)+1))
web=json.load(open("web_results.json",encoding="utf-8"))
fresh=st[(st.status=="pending")&(~st.client_id.astype(str).isin(web))].client_id.tolist()
rest=st[(~st.client_id.astype(str).isin(web))&(~st.client_id.isin(fresh))].client_id.tolist()
q=fresh+rest   # gap-fill clients first, then verification of everyone else
print("remaining: gap-fill",len(fresh),"| verify",len(rest),"| total",len(q))
sub=df.set_index("client_id").loc[q[:n]]
for cid,r in sub.iterrows(): print(cid,"|",r["Customer name"],"|",r.Branches[:35],"|",r["Business type"])

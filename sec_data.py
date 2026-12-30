"""Primary-source SEC annual facts, loaded on demand and kept separate from Yahoo."""
from datetime import date, datetime, timezone
import os
import math
import re
import threading
import time
import requests
import streamlit as st
import pandas as pd

CIK={"Apple":320193,"Microsoft":789019,"Google":1652044,"Amazon":1018724,
     "Meta":1326801,"NVIDIA":1045810,"Tesla":1318605,"Netflix":1065280}
REV_TAGS=("RevenueFromContractWithCustomerExcludingAssessedTax","Revenues","SalesRevenueNet","RevenueFromContractWithCustomerIncludingAssessedTax")
INCOME_TAGS=("NetIncomeLoss","ProfitLoss")
_GATE=threading.Lock()
_last=0.0

def _valid_annual(rows, as_of=None):
    today=as_of or date.today()
    for r in rows if isinstance(rows,list) else []:
        try:
            start=date.fromisoformat(r["start"]);end=date.fromisoformat(r["end"]);filed=date.fromisoformat(r["filed"])
            if r.get("form") not in ("10-K","10-K/A") or not 300<=(end-start).days<=400 or not start<end<=filed<=today:continue
            if not re.fullmatch(r"\d{10}-\d{2}-\d{6}",r["accn"]):continue
            val=float(r["val"])
            if not math.isfinite(val):continue
            yield dict(start=start.isoformat(),end=end.isoformat(),filed=filed.isoformat(),accn=r["accn"],value=val)
        except (ValueError,KeyError,TypeError,OverflowError):continue

def extract_annual(payload, company, as_of=None):
    """Use consolidated USD facts with matching period and accession; preserve missing net income."""
    taxonomy=payload.get("facts",{}).get("us-gaap",{})
    def facts(tags):
        return [(tag,r) for tag in tags for r in _valid_annual(taxonomy.get(tag,{}).get("units",{}).get("USD",[]),as_of)]
    revenue=[(tag,r) for tag,r in facts(REV_TAGS) if r["value"]>0]
    income=facts(INCOME_TAGS)
    # Prefer the latest filing for each actual fiscal-end date, then prefer standard revenue tag.
    selected={}
    for tag,r in revenue:
        score=(r["filed"],-REV_TAGS.index(tag),r["accn"])
        if r["end"] not in selected or score>selected[r["end"]][0]:selected[r["end"]]=(score,tag,r)
    result=[]
    for end,(_,tag,r) in sorted(selected.items(),reverse=True)[:8]:
        same=[(itag,x) for itag,x in income if (x["start"],x["end"],x["accn"])==(r["start"],r["end"],r["accn"])]
        same.sort(key=lambda item: INCOME_TAGS.index(item[0]))
        ni=same[0][1]["value"]/1e9 if same else None
        result.append({"Fiscal end":end,"Revenue ($B)":r["value"]/1e9,"Net income ($B)":ni,"Filed":r["filed"],
                       "Revenue XBRL tag":tag,"Net income XBRL tag":same[0][0] if same else None,"Accession":r["accn"],
                       "Filing":f"https://www.sec.gov/Archives/edgar/data/{CIK[company]}/{r['accn'].replace('-','')}/{r['accn']}-index.htm"})
    return pd.DataFrame(result)

def _request(company):
    global _last
    url=f"https://data.sec.gov/api/xbrl/companyfacts/CIK{CIK[company]:010d}.json"
    agent=os.getenv("SEC_USER_AGENT","BigTechAlpha Research (contact: https://github.com/jyotheeswar012-max/bigtech-alpha)")
    # One request at a time, under SEC fair access limits; no retry loop.
    with _GATE:
        delay=max(0,0.6-(time.monotonic()-_last))
        time.sleep(delay)
        try:
            r=requests.get(url,headers={"User-Agent":agent,"Accept":"application/json"},timeout=(4,12))
            r.raise_for_status()
            return r.json()
        finally:_last=time.monotonic()

@st.cache_data(ttl=21600,show_spinner=False,max_entries=8)
def get_sec_annual(company):
    return extract_annual(_request(company),company),datetime.now(timezone.utc).isoformat()

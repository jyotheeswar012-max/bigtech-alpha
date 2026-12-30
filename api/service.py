"""Provider-only FastAPI interface. No bundled CSV or simulated values are served."""
from collections import OrderedDict, defaultdict, deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from functools import wraps
import hmac
import json
import os
import threading
import time
from typing import Literal
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
import yfinance as yf
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from constants import COMPANIES, SECTOR_MAP, COMPANY_COLORS
from live_data import get_price_history, get_annual_financials, get_quarterly_financials
from market_core import aligned_history, normalise_quote, series_stats, number
from research_core import backtest, normalise_news, upcoming_dates
from sec_core import CIK, extract_annual, _request

app=FastAPI(title="BigTech Alpha", version="2.0.0", description="Public market research; no trading or financial recommendations.")
SYMBOLS=set(COMPANIES)|{"QQQ","SPY"}
PERIODS={"1M":31,"3M":92,"6M":183,"1Y":365,"3Y":1096,"5Y":1827}
CACHE=OrderedDict()
LOCK=threading.RLock()
INFLIGHT=set()
GATE=threading.BoundedSemaphore(3)
RATES=defaultdict(deque)
RATE_LOCK=threading.Lock()
TOKEN=os.getenv("ALPHA_API_TOKEN","")
def now():return datetime.now(timezone.utc).isoformat()
def symbol(value, benchmark=False):
    value=value.upper()
    if value not in (SYMBOLS if benchmark else COMPANIES):raise HTTPException(404,"Unknown symbol")
    return value

@app.middleware("http")
async def guard(request:Request, call_next):
    # Optional server-to-server credential, never injected in the browser.
    if request.url.path.startswith("/v1/"):
        if TOKEN and not hmac.compare_digest(request.headers.get("x-alpha-token",""),TOKEN):
            return JSONResponse({"detail":"Unauthorized"},status_code=401)
        # Per-process budget. Do not trust caller-supplied IP headers.
        client=request.client.host if request.client else "unknown"
        t=time.monotonic()
        with RATE_LOCK:
            for key,q in list(RATES.items()):
                while q and t-q[0]>=60:q.popleft()
                if not q:del RATES[key]
            if len(RATES)>=2048 and client not in RATES:return JSONResponse({"detail":"Service busy"},status_code=503)
            q=RATES[client]
            if len(q)>=90:return JSONResponse({"detail":"Too many requests"},status_code=429,headers={"Retry-After":"60"})
            q.append(t)
    response=await call_next(request)
    response.headers["Cache-Control"]="no-store"
    response.headers["X-Content-Type-Options"]="nosniff"
    return response

def cached(key, ttl, load):
    """Bounded TTL cache with single-flight load and explicit failure, no synthetic fallback."""
    with LOCK:
        item=CACHE.get(key)
        if item and time.monotonic()<item[0]:
            CACHE.move_to_end(key);return item[1]
        if key in INFLIGHT:raise HTTPException(503,"This research request is already running; retry shortly",headers={"Retry-After":"3"})
        if not GATE.acquire(blocking=False):raise HTTPException(503,"Provider request capacity reached; retry shortly",headers={"Retry-After":"5"})
        INFLIGHT.add(key)
    try:
        result=load()
        lifetime=ttl if result.get("status")=="available" else min(ttl,45)
        with LOCK:
            CACHE[key]=(time.monotonic()+lifetime,result)
            CACHE.move_to_end(key)
            while len(CACHE)>80:CACHE.popitem(last=False)
        return result
    finally:
        with LOCK:INFLIGHT.discard(key)
        GATE.release()

def envelope(source, data, available, **other):
    return {"status":"available" if available else "unavailable","source":source,"retrieved_at":now(),**other,**data}

def records(df):
    return json.loads(df.to_json(orient="records",date_format="iso")) if not df.empty else []

def last_allowed_daily_date(stamp=None):
    # Ignore the unfinished current US regular session, conservatively until 16:00 ET.
    local=(stamp or datetime.now(timezone.utc)).astimezone(ZoneInfo("America/New_York"))
    day=pd.Timestamp(local.date())
    return day if local.hour>=16 else day-pd.Timedelta(days=1)

def price_series(ticker, period="5y"):
    df=get_price_history(ticker,period=period)
    if df is None or df.empty or not {"Date","Price"}.issubset(df.columns):return pd.DataFrame(columns=["Date","Price","Company"])
    f=df.copy()
    f["Date"]=pd.to_datetime(f.Date,utc=True,errors="coerce").dt.tz_localize(None).dt.normalize()
    f["Price"]=pd.to_numeric(f.Price,errors="coerce")
    f=f.dropna(subset=["Date","Price"])
    f=f[f.Price.gt(0)&np.isfinite(f.Price)&(f.Date<=last_allowed_daily_date())]
    return f.sort_values("Date").drop_duplicates("Date",keep="last")

def series_points(f):
    return [{"date":str(d.date()),"price":float(p)} for d,p in zip(f.Date,f.Price)]

@app.get("/health")
def health():
    return {"status":"ok","version":"2.0.0","mode":"provider-only","timestamp":now()}

@app.get("/v1/market")
def market():
    def load():
        def one(ticker):
            f=price_series(ticker,"1mo")
            pts=series_points(f)
            latest=pts[-1] if pts else None
            previous=pts[-2] if len(pts)>=2 else None
            return {"symbol":ticker,"name":COMPANIES[ticker],"sector":SECTOR_MAP[COMPANIES[ticker]],"color":COMPANY_COLORS[ticker],
                    "price":latest["price"] if latest else None,"date":latest["date"] if latest else None,
                    "change_pct":(latest["price"]/previous["price"]-1)*100 if latest and previous else None,
                    "points":pts}
        # A fixed universe and three bounded workers. No arbitrary ticker downloads.
        with ThreadPoolExecutor(max_workers=3) as pool:
            data=list(pool.map(one,COMPANIES))
        count=sum(x["price"] is not None for x in data)
        result=envelope("Yahoo Finance · adjusted daily history",{"companies":data},count==len(data),coverage=count,total=len(data))
        if 0<count<len(data):result["status"]="partial"
        return result
    return cached("market",600,load)

@app.get("/v1/company/{ticker}/quote")
def quote(ticker:str):
    ticker=symbol(ticker)
    def load():
        try:q=normalise_quote(yf.Ticker(ticker).info)
        except Exception:q={}
        if q.get("trade_time"):q["trade_time"]=q["trade_time"].isoformat()
        return envelope("Yahoo Finance · quote and TTM snapshot",{"quote":q},any(v is not None for v in q.values()),symbol=ticker)
    return cached(("quote",ticker),120,load)

@app.get("/v1/company/{ticker}/history")
def history(ticker:str, period:Literal["1M","3M","6M","1Y","3Y","5Y"]="1Y"):
    ticker=symbol(ticker,True)
    def load():
        f=price_series(ticker,"5y" if period in {"3Y","5Y"} else "1y")
        if not f.empty:f=f[f.Date>=f.Date.max()-pd.Timedelta(days=PERIODS[period])]
        return envelope("Yahoo Finance · adjusted daily history",{"points":series_points(f),"stats":series_stats(f.Price)},len(f)>0,symbol=ticker)
    return cached(("history",ticker,period),900,load)

@app.get("/v1/compare")
def compare(a:str="AAPL",b:str="QQQ",period:Literal["1M","3M","6M","1Y","3Y","5Y"]="1Y"):
    a,b=symbol(a,True),symbol(b,True)
    if a==b:raise HTTPException(422,"Choose two different symbols")
    def load():
        with ThreadPoolExecutor(max_workers=2) as pool:
            f=list(pool.map(lambda t:price_series(t,"5y" if period in {"3Y","5Y"} else "1y"),[a,b]))
        for t,df in zip([a,b],f):df["Company"]=t
        paired=aligned_history(pd.concat(f,ignore_index=True),[a,b],PERIODS[period])
        if len(paired)<2:return envelope("Yahoo Finance",{"points":[],"stats":{}},False,symbols=[a,b],observations=0)
        vals=paired/paired.iloc[0]*100
        pts=[{"date":str(d.date()),"a":float(row[a]),"b":float(row[b])} for d,row in vals.iterrows()]
        ret=paired.pct_change(fill_method=None).dropna()
        corr=number(ret[a].corr(ret[b])) if len(ret)>1 else None
        return envelope("Yahoo Finance · overlapping adjusted daily dates",{"points":pts,"stats":{k:series_stats(paired[k]) for k in [a,b]}},True,symbols=[a,b],observations=len(vals),correlation=corr)
    return cached(("compare",a,b,period),900,load)

@app.get("/v1/company/{ticker}/financials")
def financials(ticker:str, kind:Literal["annual","quarterly","sec"]="annual"):
    ticker=symbol(ticker)
    def load():
        if kind=="sec":
            try:df=extract_annual(_request(COMPANIES[ticker]),COMPANIES[ticker])
            except Exception:df=pd.DataFrame()
            data=[{"date":r["Fiscal end"],"revenue":r["Revenue ($B)"],"income":r["Net income ($B)"],"filed":r["Filed"],"filing":r["Filing"],"accession":r["Accession"],"revenue_tag":r["Revenue XBRL tag"],"income_tag":r["Net income XBRL tag"]} for r in records(df)]
            source="SEC EDGAR Company Facts · annual reported USD"
        else:
            df=get_annual_financials(ticker) if kind=="annual" else get_quarterly_financials(ticker)
            field="FiscalEnd" if kind=="annual" else "Quarter"
            data=[{"date":r[field][:10],"revenue":number(r.get("Revenue_B")),"income":number(r.get("NetIncome_B"))} for r in records(df) if r.get(field)]
            source="Yahoo Finance · reported income statement (USD billions)"
        data.sort(key=lambda x:x["date"])
        return envelope(source,{"facts":data,"filings_url":f"https://www.sec.gov/edgar/browse/?CIK={CIK[COMPANIES[ticker]]}&owner=exclude"},bool(data),symbol=ticker,kind=kind)
    return cached(("financials",ticker,kind),21600,load)

@app.get("/v1/company/{ticker}/events")
def events(ticker:str):
    ticker=symbol(ticker)
    def load():
        t=yf.Ticker(ticker)
        dates,news=[],[]
        try:dates=upcoming_dates(t.calendar)
        except Exception:pass
        try:news=normalise_news(t.get_news(count=8))
        except Exception:pass
        return envelope("Yahoo Finance · provider estimates and publisher links",{"earnings":dates,"news":news},bool(dates or news),symbol=ticker)
    return cached(("events",ticker),900,load)

@app.get("/v1/company/{ticker}/strategy")
def strategy(ticker:str,window:int=50,fee_bps:int=Query(10,ge=0,le=100),years:int=1):
    ticker=symbol(ticker)
    if window not in {20,50,100,200} or years not in {1,3,5}:raise HTTPException(422,"Unsupported strategy parameters")
    def load():
        f=price_series(ticker,"5y")
        result=backtest(f.set_index("Date").Price,window,fee_bps)
        source="Yahoo Finance · adjusted daily history"
        if not result.empty:
            result=result.dropna(subset=["Moving average"]).iloc[2:]
            if not result.empty:result=result[result.index>=result.index.max()-pd.Timedelta(days=365*years)]
        if len(result)<2:return envelope(source,{"points":[],"stats":{}},False,symbol=ticker,observations=0)
        vals=(1+result[["Strategy return","Asset return"]]).cumprod()
        vals=100*vals/vals.iloc[0]
        vals.columns=["strategy","hold"]
        points=[{"date":str(d.date()),"strategy":float(row.strategy),"hold":float(row.hold),"position":int(result.loc[d,"Position"])} for d,row in vals.iterrows()]
        return envelope(source,{"points":points,"stats":{k:series_stats(vals[k]) for k in vals}},True,symbol=ticker,observations=len(vals),switches=int(result.Turnover.iloc[1:].sum()),window=window,fee_bps=fee_bps,years=years)
    return cached(("strategy",ticker,window,fee_bps,years),900,load)

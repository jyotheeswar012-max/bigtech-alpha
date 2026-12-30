"""Pure validation and calculations for the research dashboard."""
from datetime import datetime, timezone, timedelta
import math
import pandas as pd
import numpy as np

def number(value, positive=False):
    """Accept finite numbers only; do not replace missing values with zero."""
    try:
        val=float(value)
        if not math.isfinite(val) or (positive and val<=0): return None
        return val
    except (ValueError, TypeError, OverflowError):
        return None

def parse_epoch(value):
    try:
        val=float(value)
        if not math.isfinite(val) or val<=0: return None
        stamp=datetime.fromtimestamp(val,tz=timezone.utc)
        if stamp.year<2000 or stamp>datetime.now(timezone.utc)+timedelta(minutes=10): return None
        return stamp
    except (ValueError,TypeError,OverflowError,OSError):
        return None

def normalise_quote(info):
    """Normalize regular-session quotes and point-in-time fundamental fields."""
    if not isinstance(info,dict): return {}
    currency=info.get("currency")
    financial_currency=info.get("financialCurrency")
    # All tracked symbols trade in USD. Do not mislabel a non-USD response.
    valid_currency=currency in (None,"USD")
    price=(number(info.get("regularMarketPrice"),True) or number(info.get("currentPrice"),True)) if valid_currency else None
    prev=number(info.get("regularMarketPreviousClose"),True) or number(info.get("previousClose"),True)
    change=number(info.get("regularMarketChangePercent")) if price is not None else None
    if change is None and price is not None and prev is not None:
        change=(price/prev-1)*100
    def scale(key,divisor=1,positive=False,allow=True):
        n=number(info.get(key),positive) if allow else None
        return n/divisor if n is not None else None
    # Price and market cap in trading currency; business metrics in financial currency.
    rev=scale("totalRevenue",1e9,True,financial_currency in (None,"USD"))
    ni=scale("netIncomeToCommon",1e9,allow=financial_currency in (None,"USD"))
    return {
        "price":price,
        "change_pct":change,
        "volume":scale("regularMarketVolume",positive=True) if price is not None else None,
        "trade_time":parse_epoch(info.get("regularMarketTime")) if price is not None and number(info.get("regularMarketPrice"),True) is not None else None,
        "marketCap_B":scale("marketCap",1e9,True,valid_currency),
        "revenue_B":rev,
        "netIncome_B":ni,
        "employees_K":scale("fullTimeEmployees",1e3,True),
        "peRatio":scale("trailingPE",allow=valid_currency),
        "eps":scale("trailingEps",allow=valid_currency),
        "beta":scale("beta"),
        "net_margin":100*ni/rev if rev and ni is not None else None,
        "52w_high":scale("fiftyTwoWeekHigh",positive=True,allow=valid_currency),
        "52w_low":scale("fiftyTwoWeekLow",positive=True,allow=valid_currency),
    }

def aligned_history(frame, companies, days=None):
    """Same observation dates for every selected series. No forward fill."""
    if frame is None or frame.empty or not {"Company","Date","Price"}.issubset(frame.columns):
        return pd.DataFrame()
    fs=frame[frame.Company.isin(companies)].copy()
    fs["Date"]=pd.to_datetime(fs["Date"],errors="coerce",utc=True).dt.tz_localize(None).dt.normalize()
    fs["Price"]=pd.to_numeric(fs["Price"],errors="coerce")
    fs=fs[fs.Price.gt(0)&np.isfinite(fs.Price)].dropna(subset=["Date"])
    pivot=fs.pivot_table(index="Date",columns="Company",values="Price",aggfunc="last").sort_index()
    if not set(companies).issubset(pivot.columns):
        return pd.DataFrame()
    paired=pivot[list(companies)].dropna()
    if days and not paired.empty:
        paired=paired[paired.index>=paired.index.max()-pd.Timedelta(days=days)]
    return paired

def series_stats(series):
    s=pd.to_numeric(series,errors="coerce").dropna()
    s=s[s.gt(0)&np.isfinite(s)]
    if len(s)<2: return {"return_pct":None,"volatility_pct":None,"drawdown_pct":None}
    returns=s.pct_change(fill_method=None).dropna()
    vol=float(returns.std()*np.sqrt(252)*100) if len(returns)>1 else None
    return {"return_pct":float((s.iloc[-1]/s.iloc[0]-1)*100),"volatility_pct":vol,
            "drawdown_pct":float((s/s.cummax()-1).min()*100)}

def dated_coverage(frame, companies, date_field):
    rows=[]
    for co in companies:
        sub=frame[frame.Company.eq(co)] if "Company" in frame else pd.DataFrame()
        newest=sub[date_field].max() if date_field in sub and not sub.empty else None
        rows.append({"Company":co,"Observations":len(sub),"Latest observation":str(newest.date()) if hasattr(newest,"date") and pd.notna(newest) else (str(newest) if newest is not None and pd.notna(newest) else "Unavailable")})
    return pd.DataFrame(rows)

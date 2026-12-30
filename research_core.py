"""Shared, UI-independent market research calculations."""
from datetime import date,datetime,timezone
from urllib.parse import urlparse
import numpy as np
import pandas as pd

def safe_url(url):
    if not isinstance(url,str) or len(url)>2048:return None
    try:
        u=urlparse(url)
        return url if u.scheme=="https" and u.hostname and not u.username and not u.password else None
    except ValueError:return None

def normalise_news(items):
    result=[];seen=set()
    for raw in items if isinstance(items,list) else []:
        if not isinstance(raw,dict):continue
        c=raw.get("content",raw)
        if not isinstance(c,dict):continue
        title=c.get("title")
        canonical=c.get("canonicalUrl") or c.get("clickThroughUrl") or {}
        url=safe_url(canonical.get("url") if isinstance(canonical,dict) else canonical) or safe_url(c.get("link"))
        if not isinstance(title,str) or not title.strip() or not url or url in seen:continue
        seen.add(url)
        publisher=c.get("provider") or {}
        publisher=publisher.get("displayName") if isinstance(publisher,dict) else publisher
        publisher=publisher or c.get("publisher") or "Publisher unavailable"
        when=c.get("pubDate") or c.get("providerPublishTime")
        try:
            if isinstance(when,(int,float)):when=datetime.fromtimestamp(when,tz=timezone.utc).isoformat()
            else:when=pd.to_datetime(when,utc=True).isoformat() if when else None
        except (ValueError,TypeError,OverflowError,OSError):when=None
        result.append({"Headline":title[:300],"Publisher":str(publisher)[:100],"Published":when,"Article":url})
    return result[:8]

def upcoming_dates(calendar,today=None):
    today=today or date.today()
    values=calendar.get("Earnings Date",[]) if isinstance(calendar,dict) else []
    if not isinstance(values,(list,tuple,np.ndarray,pd.Series)):values=[values]
    out=set()
    for raw in values:
        try:
            d=pd.Timestamp(raw).date()
            if d>=today:out.add(d.isoformat())
        except (ValueError,TypeError,OverflowError):continue
    return sorted(out)

def backtest(series,window=50,fee_bps=10):
    """Signal at t close; execution at next observed close; hold from then onwards.
    Trading cost charged at each executed position change, no leverage/shorting.
    """
    if window<2 or not 0<=fee_bps<=100:raise ValueError("Invalid strategy parameters")
    s=pd.to_numeric(series,errors="coerce").dropna()
    s=s[s.gt(0)&np.isfinite(s)].sort_index()
    s=s[~s.index.duplicated(keep="last")]
    if len(s)<window+3:return pd.DataFrame()
    avg=s.rolling(window,min_periods=window).mean()
    signal=(s>avg).where(avg.notna(),pd.NA).astype("boolean")
    execute=signal.shift(1).fillna(False).astype(float)
    before=execute.shift(1,fill_value=0)
    turnover=execute.sub(before).abs()
    gross=before*s.pct_change(fill_method=None).fillna(0)
    net=(1+gross)*(1-turnover*fee_bps/10000)-1
    return pd.DataFrame({"Price":s,"Moving average":avg,"Position":execute,"Turnover":turnover,
                         "Strategy return":net,"Asset return":s.pct_change(fill_method=None).fillna(0)})


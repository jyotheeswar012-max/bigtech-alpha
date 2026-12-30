"""Cache bounded Yahoo Finance requests; provider failures never invent observations."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import pandas as pd
import streamlit as st
from constants import COMPANIES
from market_core import normalise_quote

@st.cache_data(ttl=60,show_spinner=False)
def quote_snapshot():
    import yfinance as yf
    def fetch(item):
        ticker,name=item
        try:
            return name, normalise_quote(yf.Ticker(ticker).info)
        except Exception:
            return name, {}
    # At most three concurrent lookups; same snapshot powers all views.
    with ThreadPoolExecutor(max_workers=3) as pool:
        result=dict(pool.map(fetch,COMPANIES.items()))
    return result,datetime.now(timezone.utc)

@st.cache_data(ttl=900,show_spinner=False)
def benchmark_history(symbol):
    if symbol not in {"QQQ","SPY"}:
        return pd.DataFrame(columns=["Date","Price","Company"])
    from live_data import get_price_history
    try:
        return get_price_history(symbol,period="5y")
    except Exception:
        return pd.DataFrame(columns=["Date","Price","Company"])

def snapshot_fundamentals(snapshot):
    return pd.DataFrame([{"Company":name,**row} for name,row in snapshot.items() if row]) if snapshot else pd.DataFrame()

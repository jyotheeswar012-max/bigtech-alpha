"""Independent scheduled market provider health check; no trade or personal data."""
from datetime import datetime,timezone
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import requests
from provider import quote_snapshot,benchmark_history
from live_data import get_price_history
from constants import ALL_COMPANIES
from market_core import number
url="https://bigtech-alpha.streamlit.app/"
r=requests.get(url,timeout=(5,15))
r.raise_for_status()
if "This app has gone to sleep" in r.text:print("Streamlit landing page sleeping; not claimed as app-ready.")
else:print("Streamlit landing page reachable (does not prove websocket/render health).")
quotes,stamp=quote_snapshot()
valid=[c for c in ALL_COMPANIES if number(quotes.get(c,{}).get("price"),True)]
hist=get_price_history("AAPL",period="1mo")
bench=benchmark_history("QQQ")
print("Provider snapshot",stamp,"quote coverage",len(valid),"/",len(ALL_COMPANIES))
print("Apple history",len(hist),"QQQ history",len(bench))
if len(valid)!=len(ALL_COMPANIES) or hist.empty or bench.empty:raise SystemExit("Provider coverage degraded; no synthetic substitution.")

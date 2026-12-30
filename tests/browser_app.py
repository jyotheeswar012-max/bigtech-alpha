"""Browser smoke fixture only; never deploy this file. No external data requests."""
import sys
from pathlib import Path
from datetime import datetime, timezone
import runpy
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
import pandas as pd
import live_data,provider,research_tools
from constants import ALL_COMPANIES
annual=pd.read_csv(root/"annual_metrics.csv")
quarter=pd.read_csv(root/"quarterly_revenue.csv",parse_dates=["Quarter"])
price=pd.read_csv(root/"stock_prices.csv",parse_dates=["Date"])
live_data.get_all_annual=lambda *a,**k:annual
live_data.get_all_quarterly=lambda *a,**k:quarter
live_data.get_all_price_history=lambda *a,**k:price
provider.quote_snapshot=lambda:({co:{"price":100+i,"change_pct":i-3,"marketCap_B":100*(i+1),"revenue_B":50*(i+1),"netIncome_B":10*(i+1),"trade_time":datetime(2025,1,1,15,tzinfo=timezone.utc)} for i,co in enumerate(ALL_COMPANIES)},datetime.now(timezone.utc))
provider.benchmark_history=lambda sym:price[price.Company.eq("Apple")].assign(Company=sym)
live_data.get_intraday_data=lambda *a,**k:pd.DataFrame()
research_tools.get_sec_annual=lambda company:(pd.DataFrame([{"Fiscal end":"2025-12-31","Revenue ($B)":10.,"Net income ($B)":1.,"Filed":"2026-02-01","Accession":"fixture","Filing":"https://example.invalid"}]),"2026-02-01T00:00:00Z")
research_tools.market_events=lambda company:(["2027-01-30"],[{"Headline":"TEST FIXTURE","Publisher":"Fixture","Article":"https://example.invalid","Published":"2026-01-01"}],"2026-02-01T00:00:00Z")
runpy.run_path(str(root/"nexus.py"),run_name="__main__")

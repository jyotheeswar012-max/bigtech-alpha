"""Representative provider responses, including missing quotes and benchmark history.
This test does not contact live providers or assert fake fixtures as actual data."""
import sys
from pathlib import Path
from datetime import datetime, timezone
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root))
import pandas as pd
import live_data,provider
from constants import ALL_COMPANIES
from streamlit.testing.v1 import AppTest
annual=pd.read_csv(root/"annual_metrics.csv")
quarter=pd.read_csv(root/"quarterly_revenue.csv",parse_dates=["Quarter"])
price=pd.read_csv(root/"stock_prices.csv",parse_dates=["Date"])
live_data.get_all_annual=lambda *a,**k:annual
live_data.get_all_quarterly=lambda *a,**k:quarter
live_data.get_all_price_history=lambda *a,**k:price
snapshot={co:{"price":100+i,"change_pct":i-3,"marketCap_B":100*(i+1),"revenue_B":50*(i+1),"netIncome_B":10*(i+1),"trade_time":datetime(2025,1,1,15,tzinfo=timezone.utc)} for i,co in enumerate(ALL_COMPANIES)}
snapshot["Netflix"]={}
provider.quote_snapshot=lambda:(snapshot,datetime.now(timezone.utc))
provider.benchmark_history=lambda symbol:price[price.Company.eq("Apple")].assign(Company=symbol)
live_data.get_intraday_data=lambda *a,**k:pd.DataFrame({"Open":[12.,13.],"High":[14.,15.],"Low":[11.,12.],"Close":[13.,14.],"Volume":[1,2]},index=pd.date_range("2025-01-02",periods=2))
app=AppTest.from_file(str(root/"nexus.py"),default_timeout=45)
app.run()
assert not app.exception,[e.message for e in app.exception]
for i in range(9):
    app.button(key=f"nav_{i}").click().run()
    assert not app.exception,(i,[e.message for e in app.exception])
    if i==3:
        app.radio(key="landscape_view").set_value("3D").run()
        assert not app.exception,[e.message for e in app.exception]
        app.slider(key="landscape_azimuth").set_value(120).run()
        assert not app.exception,[e.message for e in app.exception]
        app.slider(key="landscape_elevation").set_value(45).run()
        assert not app.exception,[e.message for e in app.exception]
    print(f"Provider fixture page {i}: passed",flush=True)

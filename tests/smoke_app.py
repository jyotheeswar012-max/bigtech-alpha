"""Run separately from pytest; tests actual Streamlit rendering with controlled provider fixtures."""
import sys
from pathlib import Path
from datetime import datetime,timezone
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root))
import pandas as pd
import live_data,provider
from constants import ALL_COMPANIES
from streamlit.testing.v1 import AppTest
for f in ("get_all_annual","get_all_quarterly","get_all_price_history","get_all_fundamentals"):
    setattr(live_data,f,lambda *a,**k:pd.DataFrame())
provider.quote_snapshot=lambda:({},None)
provider.benchmark_history=lambda symbol:pd.DataFrame()
live_data.get_intraday_data=lambda *a,**k:pd.DataFrame()
app=AppTest.from_file(str(root/"nexus.py"),default_timeout=45)
app.run()
assert not app.exception,[e.message for e in app.exception]
for mode in ("Provider only","Automatic","Bundled reference"):
    app.radio[0].set_value(mode).run()
    for i in range(9):
        app.button(key=f"nav_{i}").click().run()
        assert not app.exception,(mode,i,[e.message for e in app.exception])
    print(f"{mode}: 9 pages passed",flush=True)

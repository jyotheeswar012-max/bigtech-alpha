"""Run separately from pytest; exercises actual Streamlit rendering without network."""
import sys
from pathlib import Path
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
import pandas as pd
import live_data
from streamlit.testing.v1 import AppTest

for f in ("get_all_annual", "get_all_quarterly", "get_all_price_history", "get_all_fundamentals"):
    setattr(live_data, f, lambda *a, **k: pd.DataFrame())
live_data.get_multi_live_prices = lambda *a, **k: {}
live_data.get_intraday_data = lambda *a, **k: pd.DataFrame()
app = AppTest.from_file(str(root/"nexus.py"), default_timeout=45)
app.run()
assert not app.exception, [e.message for e in app.exception]
for mode in ("Automatic","Provider only","Bundled reference"):
    app.radio[0].set_value(mode).run()
    for i in range(7):
        app.button(key=f"nav_{i}").click().run()
        assert not app.exception, (mode,i,[e.message for e in app.exception])
    print(f"{mode}: 7 pages passed", flush=True)

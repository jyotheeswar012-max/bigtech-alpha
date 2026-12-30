"""Deterministic provider fixtures; no external requests in unit tests."""
from datetime import date
import pandas as pd
import numpy as np
import pytest
from sec_data import extract_annual
from research_tools import backtest,upcoming_dates,normalise_news,safe_url

def fact(val=1e9,**kwargs):
    return dict(start="2024-01-01",end="2024-12-31",filed="2025-02-01",accn="0000320193-25-000001",form="10-K",val=val,**kwargs)

def test_sec_actual_annual_matching_accession_and_restated():
    revenue=[fact(),{**fact(2e9),"filed":"2025-03-01","accn":"0000320193-25-000002"},
             {**fact(3e9),"start":"2024-10-01","form":"10-Q"},
             {**fact(4e9),"filed":"2028-01-01"}]
    income=[fact(2e8),{**fact(3e8),"filed":"2025-03-01","accn":"0000320193-25-000002"}]
    data={"facts":{"us-gaap":{"Revenues":{"units":{"USD":revenue}},"NetIncomeLoss":{"units":{"USD":income}}}}}
    df=extract_annual(data,"Apple",date(2026,1,1))
    assert len(df)==1 and df.iloc[0]["Revenue ($B)"]==2 and df.iloc[0]["Net income ($B)"]==.3
    assert df.iloc[0].Accession=="0000320193-25-000002"
    data["facts"]["us-gaap"]["NetIncomeLoss"]["units"]["USD"]=[income[0]]
    assert pd.isna(extract_annual(data,"Apple",date(2026,1,1)).iloc[0]["Net income ($B)"])
def test_sec_no_non_usd_or_partial_period():
    assert extract_annual({"facts":{"us-gaap":{"Revenues":{"units":{"EUR":[fact()]}}}}},"Apple").empty
    assert extract_annual({},"Apple").empty
def test_backtest_next_close_execution_and_cost():
    p=pd.Series([10,10,12,15,18,5,4,6],index=pd.date_range("2025-01-01",periods=8))
    r=backtest(p,2,10)
    assert r.Position.iloc[2]==0
    assert r.Position.iloc[3]==1
    assert r["Strategy return"].iloc[3]==pytest.approx(-.001)
    assert r["Strategy return"].iloc[4]==pytest.approx(.2)
    # signal on falling bar only exits next close; cannot avoid a same-day fall
    assert r.Position.iloc[5]==1
    assert r["Strategy return"].iloc[5]<0
    assert r.Position.iloc[6]==0
def test_short_or_invalid_backtest():
    assert backtest(pd.Series([1,2]),20).empty
    with pytest.raises(ValueError):backtest(pd.Series([1,2]),1)
def test_news_and_date_normalization():
    news=normalise_news([{"content":{"title":"Test title","provider":{"displayName":"Fixture source"},"canonicalUrl":{"url":"https://example.invalid/news"},"pubDate":"2025-04-01T00:00:00Z"}},
                         {"title":"Wrong scheme","link":"javascript:alert(1)"},{"title":"Bad host","link":"https://user:pass@example.invalid/"}])
    assert len(news)==1 and news[0]["Publisher"]=="Fixture source"
    assert safe_url("http://example.invalid")==None
    assert upcoming_dates({"Earnings Date":[date(2025,1,1),date(2026,1,1),date(2026,1,2)]},date(2025,12,1))==["2026-01-01","2026-01-02"]

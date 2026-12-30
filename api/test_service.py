"""Contract tests for the provider-only API. All provider responses are explicit fixtures."""
from datetime import datetime, timezone
from unittest.mock import Mock
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from api import service as s

@pytest.fixture(autouse=True)
def isolated(monkeypatch):
    s.CACHE.clear();s.RATES.clear()
    monkeypatch.setattr(s,"TOKEN","")
    def history(ticker,period="5y"):
        x=pd.date_range("2024-01-01",periods=280,freq="B")
        values=[100+0.2*i+(i%9)-4 for i in range(len(x))]
        return pd.DataFrame({"Date":x,"Price":values,"Company":ticker})
    monkeypatch.setattr(s,"get_price_history",history)
    yield

def test_health_and_auth(monkeypatch):
    c=TestClient(s.app)
    assert c.get("/health").json()["mode"]=="provider-only"
    monkeypatch.setattr(s,"TOKEN","test-only")
    assert c.get("/v1/market").status_code==401
    assert c.get("/v1/market",headers={"x-alpha-token":"test-only"}).status_code==200

def test_daily_market_and_cache():
    c=TestClient(s.app);data=c.get("/v1/market").json()
    assert data["coverage"]==8
    assert all(x["date"] and x["price"]>0 for x in data["companies"])
    assert c.get("/v1/market").json()==data

def test_outage_stays_missing(monkeypatch):
    monkeypatch.setattr(s,"get_price_history",lambda *_a,**_k:pd.DataFrame())
    data=TestClient(s.app).get("/v1/market").json()
    assert data["status"]=="unavailable" and data["coverage"]==0
    assert all(x["price"] is None and x["change_pct"] is None for x in data["companies"])

def test_dates_alignment_and_backtest():
    c=TestClient(s.app)
    data=c.get("/v1/compare?a=AAPL&b=QQQ&period=1Y").json()
    assert data["status"]=="available" and data["points"][0]["a"]==100
    assert data["points"][0]["b"]==100 and data["correlation"]==pytest.approx(1)
    r=c.get("/v1/company/AAPL/strategy?window=50&fee_bps=10&years=1")
    assert r.status_code==200,r.text
    assert r.json()["observations"]>2 and r.json()["points"][0]["strategy"]==100

def test_invalid_inputs():
    c=TestClient(s.app)
    for path in ["/v1/company/FAKE/history","/v1/company/AAPL/history?period=999","/v1/compare?a=AAPL&b=AAPL","/v1/company/AAPL/strategy?window=25","/v1/company/AAPL/strategy?fee_bps=999","/v1/company/AAPL/strategy?years=9"]:
        assert c.get(path).status_code in (404,422)

def test_quote_timestamp_and_missing(monkeypatch):
    t=Mock();t.info={"regularMarketPrice":100,"regularMarketTime":1735689600,"currency":"USD"}
    monkeypatch.setattr(s.yf,"Ticker",lambda _:t)
    d=TestClient(s.app).get("/v1/company/AAPL/quote").json()
    assert d["quote"]["price"]==100 and d["quote"]["trade_time"].startswith("2025-01-01") and d["quote"]["marketCap_B"] is None

def test_reported_financials(monkeypatch):
    monkeypatch.setattr(s,"get_annual_financials",lambda _:pd.DataFrame({"FiscalEnd":[pd.Timestamp("2025-09-30")],"Revenue_B":[100.],"NetIncome_B":[None]}))
    d=TestClient(s.app).get("/v1/company/AAPL/financials").json()
    assert d["facts"][0]=={"date":"2025-09-30","revenue":100.,"income":None}
    monkeypatch.setattr(s,"_request",lambda _:{"facts":{}})
    assert TestClient(s.app).get("/v1/company/AAPL/financials?kind=sec").json()["status"]=="unavailable"

def test_event_links(monkeypatch):
    t=Mock();t.calendar={};t.get_news.return_value=[{"title":"Fixture headline","link":"https://example.invalid/source","providerPublishTime":1735689600},{"title":"Bad","link":"javascript:alert(1)"}]
    monkeypatch.setattr(s.yf,"Ticker",lambda _:t)
    data=TestClient(s.app).get("/v1/company/AAPL/events").json()
    assert len(data["news"])==1 and data["earnings"]==[]

def test_rate_limit(monkeypatch):
    t=s.time.monotonic()
    s.RATES["testclient"].extend([t]*90)
    assert TestClient(s.app).get("/v1/market").status_code==429

def test_unfinished_us_session_is_not_a_daily_close():
    from datetime import datetime, timezone
    assert str(s.last_allowed_daily_date(datetime(2026,12,30,18,tzinfo=timezone.utc)).date())=="2026-12-29"
    assert str(s.last_allowed_daily_date(datetime(2026,12,30,22,tzinfo=timezone.utc)).date())=="2026-12-30"

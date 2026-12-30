import pandas as pd
import pytest
from market_core import normalise_quote,aligned_history,series_stats,number,parse_epoch

def test_quote_no_fabrication():
    result=normalise_quote({"regularMarketPrice":None,"marketCap":None,"totalRevenue":None})
    assert result["price"] is None
    assert result["change_pct"] is None
    assert result["marketCap_B"] is None
    assert result["net_margin"] is None

def test_positive_price_and_timestamp():
    result=normalise_quote({"regularMarketPrice":100,"previousClose":80,"regularMarketTime":1704067200,"currency":"USD","marketCap":1e9})
    assert result["price"]==100
    assert result["change_pct"]==pytest.approx(25)
    assert result["trade_time"].year==2024
    assert result["marketCap_B"]==1

def test_reject_other_currency_or_invalid_price():
    assert normalise_quote({"regularMarketPrice":100,"currency":"EUR"})["price"] is None
    assert normalise_quote({"regularMarketPrice":float("nan")})["price"] is None
    assert number(-1,True) is None
    assert parse_epoch("broken") is None

def test_aligned_history_does_not_fill_missing():
    df=pd.DataFrame({"Company":["Apple","Apple","Apple","Microsoft","Microsoft"],"Date":["2024-01-01","2024-01-02","2024-01-03","2024-01-01","2024-01-03"],"Price":[10,11,12,20,21]})
    paired=aligned_history(df,["Apple","Microsoft"])
    assert len(paired)==2
    assert paired.iloc[-1]["Apple"]==12
    assert aligned_history(df,["Apple","QQQ"]).empty

def test_series_stats_drawdown_and_return():
    result=series_stats(pd.Series([100,120,90,110]))
    assert result["return_pct"]==pytest.approx(10)
    assert result["drawdown_pct"]==pytest.approx(-25)
    assert series_stats(pd.Series([42]))["volatility_pct"] is None

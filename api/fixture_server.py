"""TEST ONLY: deterministic provider fixtures for local browser / CI tests.
Never a production entrypoint. Excluded from the production image.
"""
from datetime import date
from unittest.mock import Mock
import pandas as pd
from api import service as s

def prices(ticker,period="5y"):
    if ticker=="META":return pd.DataFrame()
    base=100+len(ticker)*17
    d=pd.date_range("2023-12-29",periods=510,freq="B")
    return pd.DataFrame({"Date":d,"Price":[base+(i*.13)+(i%7)*1.6 for i in range(len(d))],"Company":ticker})

def ticker(t):
    m=Mock()
    m.info={"regularMarketPrice":230.50,"regularMarketChangePercent":1.3,"regularMarketTime":1735689600,"currency":"USD","financialCurrency":"USD","totalRevenue":2e11,"netIncomeToCommon":5e10}
    m.calendar={"Earnings Date":[date(2090,1,1)]}
    m.get_news.return_value=[{"title":"Browser-test fixture headline","publisher":"Fixture publisher","link":"https://example.invalid/fixture","providerPublishTime":1735689600}]
    return m

s.get_price_history=prices
s.yf.Ticker=ticker
s.get_annual_financials=lambda t:pd.DataFrame({"FiscalEnd":pd.to_datetime(["2023-09-30","2024-09-30"]),"Revenue_B":[100,120],"NetIncome_B":[20,22]})
s.get_quarterly_financials=lambda t:pd.DataFrame({"Quarter":pd.to_datetime(["2024-06-30","2024-09-30"]),"Revenue_B":[30,34],"NetIncome_B":[5,6]})
s._request=lambda t:{"facts":{}}
app=s.app

"""Educational backtests and provider-attributed event research. No trading actions."""
from datetime import date,datetime,timezone
from urllib.parse import urlparse
import numpy as np
import pandas as pd
import plotly.graph_objects as go
import streamlit as st
from constants import NAME_TO_TICKER
from market_core import series_stats
from sec_data import get_sec_annual
import yfinance as yf

def annual_sec_panel(company,sf):
    st.caption("Primary source: SEC EDGAR Company Facts (XBRL), 10-K/10-K/A reported annual USD data. Separate from Yahoo Finance.")
    key=f"sec_load_{company}"
    if st.button("Load / refresh SEC annual filings",key=key,icon=":material/account_balance:"):
        try:
            with st.spinner("Reading official SEC financial facts…"):
                st.session_state[f"sec_result_{company}"]=get_sec_annual(company)
        except Exception:
            st.session_state[f"sec_result_{company}"]=False
    state=st.session_state.get(f"sec_result_{company}")
    if state is None:return
    if state is False:
        st.info("SEC data could not be retrieved. Use the original filing link above or try again later.");return
    df,stamp=state
    if df.empty:st.info("No matching consolidated annual USD facts were returned.");return
    f=df.sort_values("Fiscal end")
    fig=go.Figure()
    fig.add_bar(x=f["Fiscal end"],y=f["Revenue ($B)"],name="Revenue",marker_color="#8abde2")
    fig.add_bar(x=f["Fiscal end"],y=f["Net income ($B)"],name="Net income",marker_color="#60d2ad")
    sf(fig,330).update_layout(barmode="group",yaxis_title="USD billions")
    st.plotly_chart(fig,width="stretch",key=f"sec_chart_{company}")
    st.dataframe(df,width="stretch",hide_index=True,column_config={"Filing":st.column_config.LinkColumn("Original filing",display_text="Open")})
    st.caption(f"Retrieved {stamp[:19]} UTC. Latest filing for each fiscal end, accepted matching period/accession for net income; unavailable stays blank. Later restatements may revise past facts.")
    st.download_button("Export SEC facts",df.to_csv(index=False),file_name=f"{NAME_TO_TICKER[company]}-sec-facts.csv",mime="text/csv")

def safe_url(url):
    if not isinstance(url,str) or len(url)>2048:return None
    try:
        u=urlparse(url)
        return url if u.scheme=="https" and u.hostname and not u.username and not u.password else None
    except ValueError:return None

def normalise_news(items):
    result=[];seen=set()
    for raw in items if isinstance(items,list) else []:
        if not isinstance(raw,dict):continue
        c=raw.get("content",raw)
        if not isinstance(c,dict):continue
        title=c.get("title")
        canonical=c.get("canonicalUrl") or c.get("clickThroughUrl") or {}
        url=safe_url(canonical.get("url") if isinstance(canonical,dict) else canonical) or safe_url(c.get("link"))
        if not isinstance(title,str) or not title.strip() or not url or url in seen:continue
        seen.add(url)
        publisher=c.get("provider") or {}
        publisher=publisher.get("displayName") if isinstance(publisher,dict) else publisher
        publisher=publisher or c.get("publisher") or "Publisher unavailable"
        when=c.get("pubDate") or c.get("providerPublishTime")
        try:
            if isinstance(when,(int,float)):when=datetime.fromtimestamp(when,tz=timezone.utc).isoformat()
            else:when=pd.to_datetime(when,utc=True).isoformat() if when else None
        except (ValueError,TypeError,OverflowError,OSError):when=None
        result.append({"Headline":title[:300],"Publisher":str(publisher)[:100],"Published":when,"Article":url})
    return result[:8]

def upcoming_dates(calendar,today=None):
    today=today or date.today()
    values=calendar.get("Earnings Date",[]) if isinstance(calendar,dict) else []
    if not isinstance(values,(list,tuple,np.ndarray,pd.Series)):values=[values]
    out=set()
    for raw in values:
        try:
            d=pd.Timestamp(raw).date()
            if d>=today:out.add(d.isoformat())
        except (ValueError,TypeError,OverflowError):continue
    return sorted(out)

@st.cache_data(ttl=900,show_spinner=False,max_entries=8)
def market_events(company):
    ticker=yf.Ticker(NAME_TO_TICKER[company])
    dates=[];news=[]
    try:dates=upcoming_dates(ticker.calendar)
    except Exception:pass
    try:news=normalise_news(ticker.get_news(count=8))
    except Exception:pass
    return dates,news,datetime.now(timezone.utc).isoformat()

def events_panel(company):
    st.caption("Provider-published earnings date estimates and article links from Yahoo Finance. Dates may change; no headlines or dates are generated.")
    if st.button("Load earnings and news",key=f"events_load_{company}",icon=":material/event:"):
        st.session_state[f"events_show_{company}"]=True
    if not st.session_state.get(f"events_show_{company}"):return
    with st.spinner("Retrieving company events…"):
        dates,news,stamp=market_events(company)
    st.subheader("Upcoming earnings")
    if dates:st.write("Provider date / window: "+" – ".join(dates))
    else:st.info("No upcoming earnings date was returned.")
    st.subheader("Market news")
    if news:
        st.dataframe(pd.DataFrame(news),hide_index=True,width="stretch",
                     column_config={"Article":st.column_config.LinkColumn("Article",display_text="Read source")})
    else:st.info("No recent article metadata was returned.")
    st.caption(f"Retrieved {stamp[:19]} UTC · open original publisher for the article.")

def backtest(series,window=50,fee_bps=10):
    """Signal at t close; execution at next observed close; hold from then onwards.
    Trading cost charged at each executed position change, no leverage/shorting.
    """
    if window<2 or not 0<=fee_bps<=100:raise ValueError("Invalid strategy parameters")
    s=pd.to_numeric(series,errors="coerce").dropna()
    s=s[s.gt(0)&np.isfinite(s)].sort_index()
    s=s[~s.index.duplicated(keep="last")]
    if len(s)<window+3:return pd.DataFrame()
    avg=s.rolling(window,min_periods=window).mean()
    signal=(s>avg).where(avg.notna(),pd.NA).astype("boolean")
    execute=signal.shift(1).fillna(False).astype(float)
    before=execute.shift(1,fill_value=0)
    turnover=execute.sub(before).abs()
    gross=before*s.pct_change(fill_method=None).fillna(0)
    net=(1+gross)*(1-turnover*fee_bps/10000)-1
    return pd.DataFrame({"Price":s,"Moving average":avg,"Position":execute,"Turnover":turnover,
                         "Strategy return":net,"Asset return":s.pct_change(fill_method=None).fillna(0)})

def strategy_lab(prices,companies,source,sf):
    st.markdown("### Historical strategy lab")
    st.caption("Educational example: long/cash moving-average rule compared with buy-and-hold, using actual adjusted daily closes. No forecast, recommendation or trading execution.")
    if source!="Yahoo Finance" or prices.empty:
        st.info("Historical strategy lab requires provider price observations.");return
    co=st.selectbox("Company",companies,key="strategy_company")
    c1,c2,c3=st.columns(3)
    window=c1.selectbox("Moving-average sessions",[20,50,100,200],index=1,key="strategy_window")
    fees=c2.slider("Cost per transaction (basis points)",0,100,10,5,key="strategy_fees")
    years=c3.selectbox("Evaluation window",[1,3,5],key="strategy_years")
    f=prices[prices.Company.eq(co)].copy()
    f["Date"]=pd.to_datetime(f.Date,errors="coerce",utc=True).dt.tz_localize(None)
    result=backtest(f.dropna(subset=["Date"]).set_index("Date").Price,window,fees)
    if result.empty:st.info("Insufficient validated history for this moving average.");return
    result=result.dropna(subset=["Moving average"]).iloc[2:]
    result=result[result.index>=result.index.max()-pd.Timedelta(days=365*years)]
    if len(result)<2:st.info("Insufficient evaluation observations after warm-up.");return
    # Rebase to 100 at first visible close; returns start on the following bar.
    values=(1+result[["Strategy return","Asset return"]]).cumprod()
    values=values/values.iloc[0]*100
    values.columns=["Historical rule","Buy and hold"]
    fig=go.Figure()
    for col,color in zip(values.columns,["#a8d9eb","#a0a8b7"]):fig.add_scatter(x=values.index,y=values[col],name=col,mode="lines",line=dict(color=color,width=2.5))
    sf(fig,360).update_layout(yaxis_title="Value rebased to 100",hovermode="x unified")
    st.plotly_chart(fig,width="stretch",key="strategy_chart")
    stats=pd.DataFrame([{"Series":col,**series_stats(values[col])} for col in values])
    st.dataframe(stats,hide_index=True,width="stretch",column_config={"return_pct":st.column_config.NumberColumn("Period return (%)",format="%.2f"),"volatility_pct":st.column_config.NumberColumn("Annualized volatility (%)",format="%.2f"),"drawdown_pct":st.column_config.NumberColumn("Max drawdown (%)",format="%.2f")})
    st.caption(f"{len(values)} observed sessions · {int(result.Turnover.iloc[1:].sum())} position changes in the displayed period. Signal calculated at close, executed next observed close; cost at each switch. Cash earns zero interest; excludes taxes and other costs. Backtest is not actual performance.")
    st.download_button("Export strategy results",pd.concat([result,values],axis=1).to_csv(),file_name=f"{NAME_TO_TICKER[co]}-historical-rule.csv",mime="text/csv")

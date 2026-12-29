"""Provider-only market quotes, with explicit missing-data states and dated bars."""
from datetime import datetime
from zoneinfo import ZoneInfo
import math
import pandas as pd
import streamlit as st
import plotly.graph_objects as go
from plotly.subplots import make_subplots
from constants import NAME_TO_TICKER, COLORS
from design import fmt_num

@st.cache_data(ttl=60,show_spinner=False)
def _quotes():
    from live_data import get_multi_live_prices
    return get_multi_live_prices(), datetime.now(ZoneInfo("America/New_York"))

@st.cache_data(ttl=300,show_spinner=False)
def _bars(ticker,period,interval):
    from live_data import get_intraday_data
    return get_intraday_data(ticker,period=period,interval=interval)

def render_ld(sel_companies, _live_ok, _autorefresh_ok):
    st.markdown('<p class="page-title">Market quotes</p>', unsafe_allow_html=True)
    st.caption("Provider snapshots · USD · Quotes may be delayed, even during trading hours.")
    if not _live_ok:
        st.info("Choose Automatic or Provider only in the sidebar to request Yahoo Finance quotes.")
        return
    left,right=st.columns([3,2])
    auto=left.toggle("Auto-refresh quotes every 60 seconds",value=False)
    if auto and _autorefresh_ok:
        from streamlit_autorefresh import st_autorefresh
        st_autorefresh(interval=60_000, key="market_refresh")
    if right.button("Refresh quotes",key="refresh_quotes"):
        _quotes.clear()
        _bars.clear()
        st.rerun()
    try:
        with st.spinner("Requesting latest provider quotes…"):
            quote, retrieved = _quotes()
    except Exception:
        quote, retrieved = {}, datetime.now(ZoneInfo("America/New_York"))
    available=[]; cards=[]
    for co in sel_companies:
        d=quote.get(co,{})
        p=d.get("price")
        good=p is not None and math.isfinite(float(p)) and float(p)>0
        value=fmt_num(p,"${:,.2f}") if good else "—"
        change=fmt_num(d.get("change_pct"),"{:+.2f}%") if good else "—"
        sign="positive" if good and d.get("change_pct") is not None and d["change_pct"]>=0 else "negative"
        cards.append(f'<div class="alpha-stock"><small>{NAME_TO_TICKER[co]}</small><b>{co}</b><strong>{value}</strong><div class="alpha-trend {sign}">{change}</div><span>{"Provider quote" if good else "Unavailable"}</span></div>')
        if good:
            available.append({"Company":co,"Ticker":NAME_TO_TICKER[co],"Price (USD)":p,"Change (%)":d.get("change_pct"),"Volume":d.get("volume")})
    st.markdown('<div class="alpha-stocks">'+"".join(cards)+'</div>',unsafe_allow_html=True)
    st.caption(f"{len(available)}/{len(sel_companies)} quotes available · Retrieved {retrieved:%d %b %Y, %H:%M:%S %Z} · Retrieval time is not exchange trade time.")
    if not available:
        st.warning("No quotes returned by the provider. Try refreshing later; no historical or invented price is substituted here.")
    else:
        st.dataframe(pd.DataFrame(available),hide_index=True,width="stretch")
    st.markdown('<div class="alpha-section"><h2>Price & volume explorer</h2></div>',unsafe_allow_html=True)
    c1,c2=st.columns([2,1])
    company=c1.selectbox("Company",sel_companies,key="quote_chart_company")
    window=c2.selectbox("Window",["5 days","1 month","1 day"],key="quote_chart_window")
    period,interval={"5 days":("5d","30m"),"1 month":("1mo","1d"),"1 day":("1d","5m")}[window]
    with st.spinner("Loading dated price bars…"):
        try:
            bars=_bars(NAME_TO_TICKER[company],period,interval)
        except Exception:
            bars=pd.DataFrame()
    if bars.empty:
        st.info("No price bars available for this company right now.")
        return
    fig=make_subplots(rows=2,cols=1,shared_xaxes=True,row_heights=[.74,.26],vertical_spacing=.03)
    if all(c in bars for c in ("Open","High","Low","Close")):
        fig.add_trace(go.Candlestick(x=bars.index,open=bars.Open,high=bars.High,low=bars.Low,close=bars.Close,name=company,increasing_line_color="#77e8c8",decreasing_line_color="#ff9a9a"),row=1,col=1)
    else:
        fig.add_trace(go.Scatter(x=bars.index,y=bars.Close,mode="lines",name=company,line=dict(color=COLORS[company],width=2)),row=1,col=1)
    if "Volume" in bars:
        fig.add_trace(go.Bar(x=bars.index,y=bars.Volume,marker_color="#6188aa",name="Volume"),row=2,col=1)
    fig.update_layout(height=460,paper_bgcolor="#111b2a",plot_bgcolor="#111b2a",font=dict(color="#b9c9db",size=12),xaxis_rangeslider_visible=False,showlegend=False,margin=dict(l=20,r=20,t=18,b=20))
    fig.update_xaxes(gridcolor="#24354b")
    fig.update_yaxes(gridcolor="#24354b")
    st.plotly_chart(fig,width="stretch",config={"displayModeBar":False})
    st.caption(f"Actual returned observations: {bars.index[0]:%d %b %Y %H:%M} to {bars.index[-1]:%d %b %Y %H:%M} (UTC). The provider may return a wider window or daily bars when intraday data is unavailable.")
    st.download_button("Download returned price bars",bars.to_csv().encode(),file_name=f"{NAME_TO_TICKER[company]}-price-bars.csv",mime="text/csv")

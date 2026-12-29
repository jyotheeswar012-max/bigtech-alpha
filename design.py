"""Presentation helpers. Labels distinguish provider data from bundled reference data."""
from pathlib import Path
import base64
import html
import math
import pandas as pd
import numpy as np
import streamlit as st
import plotly.graph_objects as go
from constants import NAME_TO_TICKER, COLORS

def apply_design():
    css = (Path(__file__).parent / "assets" / "theme.css").read_text()
    st.markdown(f"<style>{css}</style>", unsafe_allow_html=True)

def fmt_num(value, pattern):
    try:
        return pattern.format(float(value)) if math.isfinite(float(value)) else "—"
    except (TypeError, ValueError):
        return "—"

def hero():
    file = Path(__file__).parent / "assets" / "city.webp"
    bg = ""
    if file.exists():
        img = base64.b64encode(file.read_bytes()).decode("ascii")
        bg = f' style="background-image:linear-gradient(90deg,#090f1cf5 0%,#090f1cbf 48%,#090f1c10 100%),url(data:image/webp;base64,{img})"'
    st.markdown(f'''
    <div class="alpha-hero"{bg}>
      <div class="alpha-eyebrow">BIGTECH ALPHA / MARKET INTELLIGENCE</div>
      <h1>Understand the forces<br>shaping <em>big tech.</em></h1>
      <p>Explore the financial performance of eight technology giants. Compare prices, earnings and risk using transparent, dated data.</p>
      <div class="alpha-hero-foot">APPLE · MICROSOFT · ALPHABET · AMAZON · META · NVIDIA · TESLA · NETFLIX</div>
    </div>''', unsafe_allow_html=True)

def market_pulse(price_df, companies, source):
    """Latest dated daily observation and 20-observation trend; never a streaming quote."""
    st.markdown('<div class="alpha-section"><h2>Market pulse</h2><span>Latest daily observation · USD</span></div>', unsafe_allow_html=True)
    cards = []
    for company in companies:
        s = price_df[price_df.Company.eq(company)].sort_values("Date").dropna(subset=["Price"]).tail(20)
        s = s[s.Price.gt(0)]
        ticker = NAME_TO_TICKER[company]
        name = html.escape(company)
        if s.empty:
            cards.append(f'<div class="alpha-stock"><small>{ticker}</small><b>{name}</b><strong>—</strong><span>Unavailable</span></div>')
            continue
        close = float(s.Price.iloc[-1])
        pct = (close/float(s.Price.iloc[-2])-1)*100 if len(s)>1 else None
        a = s.Price.to_numpy()
        lo, hi = a.min(), a.max()
        pts = " ".join(f"{i/(max(len(a)-1,1))*112:.1f},{27-(x-lo)/(hi-lo or 1)*23:.1f}" for i,x in enumerate(a))
        sign = "positive" if pct is not None and pct >= 0 else "negative"
        change = f"{pct:+.2f}%" if pct is not None else "—"
        # inline SVG only for a data chart (not decorative artwork)
        spark = f'<svg viewBox="0 0 112 30" aria-hidden="true"><polyline points="{pts}" fill="none" stroke="currentColor" stroke-width="1.7" vector-effect="non-scaling-stroke"/></svg>'
        cards.append(f'<div class="alpha-stock"><small>{ticker}</small><b>{name}</b><strong>${close:,.2f}</strong><div class="alpha-trend {sign}">{change}{spark}</div><span>{s.Date.iloc[-1]:%d %b %Y}</span></div>')
    st.markdown('<div class="alpha-stocks">' + "".join(cards) + "</div>", unsafe_allow_html=True)
    st.caption(f"Source: {source}. Change is against the preceding available observation; not an intraday quote.")

def compare_history(price_df, companies, source, sf):
    st.markdown('<div class="alpha-section"><h2>Head-to-head</h2><span>Choose any two companies</span></div>', unsafe_allow_html=True)
    if len(companies)<2:
        st.info("Select at least two companies in Filters to compare them.")
        return
    c1,c2,c3=st.columns([2,2,2])
    first=c1.selectbox("Company A",companies,index=0,key="comp_a")
    others=[c for c in companies if c!=first]
    second=c2.selectbox("Company B",others,index=0,key="comp_b")
    window=c3.selectbox("Time window",["1 month","3 months","1 year","All available"],index=2)
    pivot=price_df[price_df.Company.isin([first,second])].pivot_table(index="Date",columns="Company",values="Price").sort_index()
    if not {first,second}.issubset(pivot.columns):
        st.info("Both companies need dated prices to compare.")
        return
    paired=pivot[[first,second]].dropna()
    paired=paired[(paired>0).all(axis=1)]
    if not paired.empty and window!="All available":
        days={"1 month":31,"3 months":92,"1 year":365}[window]
        paired=paired[paired.index>=paired.index.max()-pd.Timedelta(days=days)]
    if len(paired)<2:
        st.info("Not enough overlapping observations for this time window.")
        return
    indexed=paired/paired.iloc[0]*100
    fig=go.Figure()
    for company in indexed:
        fig.add_scatter(x=indexed.index,y=indexed[company],name=company,line=dict(color=COLORS[company],width=2.8),hovertemplate="%{x|%d %b %Y}<br>Index %{y:.2f}<extra></extra>")
    fig.add_hline(y=100,line_dash="dot",line_color="#687993")
    sf(fig,340).update_layout(yaxis_title="Starting value = 100",hovermode="x unified")
    st.plotly_chart(fig, width="stretch",config={"displayModeBar":False},key="head_to_head")
    st.caption(f"{paired.index[0]:%d %b %Y} to {paired.index[-1]:%d %b %Y} · {len(paired)} shared observations · {source}")
    st.download_button("Download comparison CSV",indexed.to_csv().encode(),"bigtech-comparison.csv","text/csv",key="compare_download")

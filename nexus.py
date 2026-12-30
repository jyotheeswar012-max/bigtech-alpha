"""
╔══════════════════════════════════════════════════════════════════╗
║  BIGTECH ALPHA — Big Tech Intelligence Platform  v6.2           ║
║  Live data: Apple · Microsoft · Google · Amazon · Meta          ║
║             NVIDIA · Tesla · Netflix                             ║
║  Run: streamlit run nexus.py                                     ║
╚══════════════════════════════════════════════════════════════════╝

Architecture
────────────
nexus.py                      ← this file: config, data loading, sidebar, router
pg_command_center.py          ← Page 1
pg_stock_performance.py       ← Page 2
pg_revenue_earnings.py        ← Page 3
pg_competitive_analysis.py   ← Page 4
pg_deep_analytics.py          ← Page 5
pg_ai_insights.py             ← Page 6
nexus_ld_page.py              ← Page 7  (Live Dashboard)
live_data.py                  ← yfinance data layer
constants.py                  ← single source of truth: companies, colours, TTLs
"""

import streamlit as st
import pandas as pd
import numpy as np
import plotly.graph_objects as go
from datetime import datetime
from pathlib import Path

from constants import (
    COLORS, ALL_COMPANIES, COMPANIES, COMPANY_COLORS, NAME_TO_TICKER, DATA_TTL,
)

st.set_page_config(
    page_title="BigTech Alpha | Market intelligence", page_icon="📈",
    layout="wide", initial_sidebar_state="auto"
)

from design import apply_design
from research import pulse, performance_lab, landscape, render_research, render_sources, metric_cards, block_title
from provider import quote_snapshot, snapshot_fundamentals
apply_design()

PL = dict(
    paper_bgcolor="#151e2d", plot_bgcolor="#151e2d",
    font=dict(family="Inter", color="#c5d0df", size=12),
    xaxis=dict(gridcolor="rgba(255,255,255,0.05)", zerolinecolor="rgba(255,255,255,0.08)", color="#64748b"),
    yaxis=dict(gridcolor="rgba(255,255,255,0.05)", zerolinecolor="rgba(255,255,255,0.08)", color="#64748b"),
    margin=dict(l=22, r=22, t=54, b=22),
    legend=dict(bgcolor="rgba(0,0,0,0)", borderwidth=1,
                font=dict(size=10, color="#94a3b8"), orientation='h', y=1.12),
)

PAGE_NAMES = ["Overview","Stock performance","Revenue & earnings","Company comparison","Risk & analytics","Data insights","Market quotes","Company research","Data observatory"]
PAGE_CC, PAGE_SP, PAGE_RE, PAGE_CA, PAGE_DA, PAGE_AI, PAGE_LD, PAGE_RESEARCH, PAGE_SOURCES = range(9)
SLUGS=["overview","stocks","earnings","comparison","risk","insights","quotes","research","sources"]
NAV_ICONS=["dashboard","show_chart","account_balance","compare_arrows","analytics","insights","candlestick_chart","search","database"]
if "page_idx" not in st.session_state:
    requested=st.query_params.get("view","overview")
    st.session_state.page_idx=SLUGS.index(requested) if requested in SLUGS else 0


def hex_to_rgba(h, a=0.15):
    h = h.lstrip('#')
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return f'rgba({r},{g},{b},{a})'


def sf(fig, h=360, legend=True):
    kw = dict(**PL, height=h)
    if not legend:
        kw['showlegend'] = False
    fig.update_layout(**kw)
    return fig


def sec(title, tag="", closed=False):
    tag_cls = 'sec-tag closed' if closed else 'sec-tag'
    t = f'<div class="{tag_cls}">{tag}</div>' if tag else ''
    st.markdown(
        f'<div class="sec"><div class="sec-title">{title}</div>'
        f'<div class="sec-line"></div>{t}</div>',
        unsafe_allow_html=True)


def nav_to(idx):
    st.session_state.page_idx = idx
    st.query_params["view"] = SLUGS[idx]


try:
    from live_data import (
        get_live_price, get_intraday_data, get_multi_live_prices,
        get_all_fundamentals, get_all_price_history,
        get_all_quarterly, get_all_annual, merge_with_csv,
        is_market_open,
    )
    _live_ok = True
except ImportError:
    _live_ok = False

try:
    from streamlit_autorefresh import st_autorefresh
    _autorefresh_ok = True
except ImportError:
    _autorefresh_ok = False


@st.cache_data(show_spinner=False)
def load_csv():
    from constants import CSV_FILES
    base = Path(__file__).parent
    q = pd.read_csv(base / CSV_FILES["quarterly"], parse_dates=["Quarter"])
    a = pd.read_csv(base / CSV_FILES["annual"])
    p = pd.read_csv(base / CSV_FILES["prices"], parse_dates=["Date"])
    return q, a, p


@st.cache_data(ttl=DATA_TTL["annual"], show_spinner=False)
def load_live_annual():
    if not _live_ok:
        return pd.DataFrame()
    try:
        return get_all_annual()
    except Exception:
        return pd.DataFrame()


@st.cache_data(ttl=DATA_TTL["quarterly"], show_spinner=False)
def load_live_quarterly():
    if not _live_ok:
        return pd.DataFrame()
    try:
        return get_all_quarterly()
    except Exception:
        return pd.DataFrame()


@st.cache_data(ttl=DATA_TTL["price_history"], show_spinner=False)
def load_live_prices():
    if not _live_ok:
        return pd.DataFrame()
    try:
        return get_all_price_history(period="5y")
    except Exception:
        return pd.DataFrame()


@st.cache_data(ttl=DATA_TTL["fundamentals"], show_spinner=False)
def load_live_fundamentals():
    if not _live_ok:
        return pd.DataFrame()
    try:
        return get_all_fundamentals()
    except Exception:
        return pd.DataFrame()


def select_dataset(provider, reference, mode, required):
    """Accept only nonempty provider datasets with actual valid observations."""
    if mode == "Bundled reference":
        return reference.copy(), "Bundled reference (unverified)"
    if provider is not None and not provider.empty and set(required).issubset(provider.columns):
        prov=provider.copy()
        value="Price" if "Price" in prov else "Revenue_B"
        prov[value]=pd.to_numeric(prov[value],errors="coerce")
        prov=prov[prov[value].gt(0)&np.isfinite(prov[value]) & prov["Company"].isin(ALL_COMPANIES)]
        if not prov.empty:
            return prov, "Yahoo Finance"
    if mode == "Provider only":
        return reference.iloc[:0].copy(), "Unavailable"
    return reference.copy(), "Bundled reference (unverified)"


@st.cache_data(ttl=DATA_TTL["merged_pipeline"], show_spinner=False)
def build_merged_data(mode):
    q_csv, ann_csv, price_csv = load_csv()
    if mode == "Bundled reference":
        live_ann = live_q = live_p = pd.DataFrame()
    else:
        live_ann, live_q, live_p = load_live_annual(), load_live_quarterly(), load_live_prices()
    # The provider helper appends a TTM estimate labeled calendar year and
    # repeats today's market cap/headcount over past years. Never chart these
    # as historical fiscal-year observations.
    if not live_ann.empty:
        live_ann = live_ann.copy()
        if "is_ttm" in live_ann:
            live_ann = live_ann[~live_ann["is_ttm"].fillna(False).astype(bool)]
        for col in ("MarketCap_B", "Employees_K"):
            live_ann[col] = np.nan
    ann_df, a_src = select_dataset(live_ann, ann_csv, mode, ["Company","Year","Revenue_B","NetIncome_B"])
    q_df, q_src = select_dataset(live_q, q_csv, mode, ["Company","Quarter","Revenue_B","NetIncome_B"])
    price_df, p_src = select_dataset(live_p, price_csv, mode, ["Company","Date","Price"])
    q_df["Quarter"] = pd.to_datetime(q_df["Quarter"])
    price_df["Date"] = pd.to_datetime(price_df["Date"], utc=True).dt.tz_localize(None)
    ann_df["Year"] = ann_df["Year"].astype(int)
    return ann_df, q_df, price_df, (a_src, q_src, p_src)


# Compact sidebar. Filters and data controls stay accessible without filling the page.
with st.sidebar:
    st.markdown('<div class="logo-wrap"><div class="brand-mark">α</div><div><div class="logo-text">BIGTECH ALPHA</div><div class="logo-sub">Research workspace</div></div></div>',unsafe_allow_html=True)
    st.caption("WORKSPACE")
    for i in [PAGE_CC,PAGE_LD,PAGE_RESEARCH,PAGE_SP,PAGE_RE,PAGE_CA,PAGE_DA,PAGE_AI,PAGE_SOURCES]:
        if i==PAGE_SP: st.caption("ANALYSIS")
        if i==PAGE_SOURCES: st.caption("TRANSPARENCY")
        if st.button(PAGE_NAMES[i],key=f"nav_{i}",icon=f":material/{NAV_ICONS[i]}:",type="primary" if st.session_state.page_idx==i else "secondary",width="stretch"):
            nav_to(i)
            st.rerun()
    st.markdown('<div class="sidebar-divider"></div>',unsafe_allow_html=True)
    with st.expander("Watchlist & data settings",expanded=False):
        sel_companies=st.multiselect("Companies",ALL_COMPANIES,default=ALL_COMPANIES,key="watchlist")
        if not sel_companies:
            st.caption("No selection: all companies shown.")
            sel_companies=ALL_COMPANIES
        mode=st.radio("Data source",["Provider only","Automatic","Bundled reference"],help="Provider only never substitutes bundled observations. Automatic uses reference only when a complete dataset is unavailable. Reference data is unverified.")
        if st.button("Refresh data",icon=":material/refresh:",width="stretch"):
            st.cache_data.clear()
            st.rerun()

with st.spinner("Loading financial datasets…"):
    ann_df,q_df,price_df,sources=build_merged_data(mode)
    snapshot,retrieved=({},None)
    if _live_ok and mode!="Bundled reference" and st.session_state.page_idx in (PAGE_CC,PAGE_LD,PAGE_RESEARCH,PAGE_CA,PAGE_DA,PAGE_SOURCES):
        try:
            snapshot,retrieved=quote_snapshot()
        except Exception:
            pass
    fund_df=snapshot_fundamentals(snapshot)


def best_common_year(df, all_cos=None):
    if all_cos is None:
        all_cos = ALL_COMPANIES
    sub = df[df['Company'].isin(all_cos)]
    if sub.empty:
        return int(df['Year'].max()) if not df.empty else 2025
    yc = sub.groupby('Year')['Company'].nunique()
    if yc.empty:
        return int(df['Year'].max())
    valid = yc[yc >= max(1, len(all_cos) // 2)]
    return int(valid.index.max()) if not valid.empty else int(yc.index.max())


def get_latest_slice(df, companies, fallback_year=None):
    if df.empty:
        return df.iloc[:0].copy(), fallback_year or 2025
    sub = df[df['Company'].isin(companies)]
    if sub.empty:
        return df.iloc[:0].copy(), fallback_year or 2025
    yr = best_common_year(sub, companies) if fallback_year is None else fallback_year
    return sub[sub['Year'] == yr].copy(), yr


COMMON_LATEST_YEAR = best_common_year(ann_df)
SLIDER_MIN = min([int(ann_df["Year"].min()) if not ann_df.empty else 2020, int(price_df["Date"].min().year) if not price_df.empty else 2020])
SLIDER_MAX = max(COMMON_LATEST_YEAR, int(price_df["Date"].max().year) if not price_df.empty else COMMON_LATEST_YEAR)
if SLIDER_MIN >= SLIDER_MAX:
    SLIDER_MAX = SLIDER_MIN + 1
ALL_YEARS = sorted(ann_df["Year"].unique().tolist()) if not ann_df.empty else [COMMON_LATEST_YEAR]

_HELPERS = dict(
    sec=sec, sf=sf, hex_to_rgba=hex_to_rgba,
    get_latest_slice=get_latest_slice,
    best_common_year=best_common_year,
)


with st.sidebar:
    count = sum(src == "Yahoo Finance" for src in sources)
    st.markdown(f'<div class="source-summary"><span class="status-dot {"active" if count else ""}"></span><b>{count}/3 provider datasets</b><small>{len(sel_companies)} companies selected · {mode}</small></div>',unsafe_allow_html=True)
    st.caption("Market data may be delayed.")

page_idx = st.session_state.page_idx


def page_header_range(title_html, key_suffix):
    title_col,yr_col=st.columns([3,2],vertical_alignment="center")
    with title_col:
        st.markdown(f'<div class="page-title">{title_html}</div>',unsafe_allow_html=True)
    with yr_col:
        yr=st.slider("Year range",SLIDER_MIN,SLIDER_MAX,(SLIDER_MIN,SLIDER_MAX),key=f"yr_range_{key_suffix}_{mode}")
    return yr


def page_header_single(title_html,key_suffix):
    title_col,yr_col=st.columns([3,1],vertical_alignment="center")
    with title_col:
        st.markdown(f'<div class="page-title">{title_html}</div>',unsafe_allow_html=True)
    with yr_col:
        yr=st.selectbox("Fiscal year",ALL_YEARS,index=len(ALL_YEARS)-1,key=f"yr_single_{key_suffix}_{mode}")
    return yr


date_label = f"History through {price_df['Date'].max():%d %b %Y}" if not price_df.empty else "Price history unavailable"
st.markdown('<div class="alpha-status"><b>US TECHNOLOGY EQUITIES</b><span class="source">'+("Provider data" if all(x=="Yahoo Finance" for x in sources) else "Limited data coverage")+'</span><span>'+date_label+'</span></div>',unsafe_allow_html=True)
if any("Bundled" in src for src in sources):
    st.warning("This view includes clearly labeled, unverified bundled reference data. It is not current market data.")
if page_idx == PAGE_CC:
    pulse(snapshot,retrieved,price_df,sel_companies,sources[2])
    c1,c2=st.columns(2)
    if c1.button("Explore company research",icon=":material/search:",key="go_research",width="stretch"):
        nav_to(PAGE_RESEARCH);st.rerun()
    if c2.button("Open market quotes",icon=":material/candlestick_chart:",key="go_quotes",width="stretch"):
        nav_to(PAGE_LD);st.rerun()
    performance_lab(price_df,sel_companies,sources[2],sf,key="home_lab")
    with st.expander("Financial overview",expanded=False):
        from pg_command_center import render_cc
        year_range=page_header_range("Financial reporting","cc")
        render_cc(ann_df,q_df,price_df,fund_df,sel_companies,year_range,COMMON_LATEST_YEAR,COLORS,PL,**_HELPERS)
elif page_idx == PAGE_SP:
    from pg_stock_performance import render_sp
    year_range=page_header_range("Stock performance","sp")
    st.caption(f"Source: {sources[2]} · daily adjusted history")
    trends,strategy=st.tabs(["Price analysis","Historical strategy lab"])
    with trends:
        render_sp(price_df,ann_df,sel_companies,year_range,COLORS,PL,sec,sf)
    with strategy:
        from research_tools import strategy_lab
        strategy_lab(price_df,sel_companies,sources[2],sf)
elif page_idx == PAGE_RE:
    from pg_revenue_earnings import render_re
    year_range=page_header_range("Revenue & earnings","re")
    st.caption(f"Annual: {sources[0]} · Quarterly: {sources[1]} · reported fiscal periods may differ by company")
    render_re(ann_df,q_df,sel_companies,year_range,COLORS,PL,sec,sf,hex_to_rgba)
elif page_idx == PAGE_CA:
    from pg_competitive_analysis import render_ca
    sel_year=page_header_single("Company comparison","ca")
    st.caption(f"Annual: {sources[0]}")
    landscape(ann_df[ann_df.Year.eq(sel_year)],snapshot,sel_companies,sf)
    render_ca(ann_df,sel_companies,sel_year,COLORS,PL,sec,sf,hex_to_rgba)
elif page_idx == PAGE_DA:
    from pg_deep_analytics import render_da
    year_range=page_header_range("Risk & analytics","da")
    st.caption(f"Prices: {sources[2]} · Annual: {sources[0]}")
    render_da(ann_df,price_df,sel_companies,year_range,COLORS,PL,sec,sf,snapshot=snapshot)
elif page_idx == PAGE_AI:
    from pg_ai_insights import render_ai
    sel_year=page_header_single("Data insights","ai")
    st.caption(f"Annual: {sources[0]}")
    render_ai(ann_df,sel_companies,sel_year,COLORS,PL,sec,sf)
elif page_idx == PAGE_LD:
    from nexus_ld_page import render_ld
    render_ld(sel_companies,_live_ok and mode!="Bundled reference",_autorefresh_ok,snapshot=snapshot,retrieved=retrieved)
elif page_idx == PAGE_RESEARCH:
    render_research(price_df,ann_df,q_df,snapshot,sel_companies,sources,sf,allow_external=mode!="Bundled reference")
elif page_idx == PAGE_SOURCES:
    render_sources(ann_df,q_df,price_df,sources,snapshot,sel_companies,retrieved)

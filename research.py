"""Interactive market overview, research desk, data observatory."""
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from pathlib import Path
import base64
import html
import math
import pandas as pd
import numpy as np
import plotly.graph_objects as go
import streamlit as st
from constants import ALL_COMPANIES, NAME_TO_TICKER, COLORS, SECTOR_MAP
from market_core import number, aligned_history, series_stats, dated_coverage
from design import fmt_num
from research_tools import annual_sec_panel,events_panel

SEC_CIK={"Apple":320193,"Microsoft":789019,"Google":1652044,"Amazon":1018724,
         "Meta":1326801,"NVIDIA":1045810,"Tesla":1318605,"Netflix":1065280}
WINDOWS={"1M":31,"3M":92,"6M":183,"1Y":365,"5Y":1827}
ET=ZoneInfo("America/New_York")

def quote_time(stamp):
    if stamp is None or not hasattr(stamp,"astimezone"): return "Trade time unavailable"
    return stamp.astimezone(ET).strftime("%d %b, %H:%M %Z")

def image_bg(filename):
    file=Path(__file__).parent/"assets"/filename
    if not file.exists(): return ""
    data=base64.b64encode(file.read_bytes()).decode("ascii")
    return f' style="background-image:linear-gradient(90deg,#101725 2%,#101725dc 45%,#10172512 100%),url(data:image/webp;base64,{data})"'

def block_title(title,subtitle=None):
    st.markdown(f'<div class="alpha-section"><div class="section-heading">{html.escape(title)}</div><span>{html.escape(subtitle or "")}</span></div>',unsafe_allow_html=True)

def change_text(val):
    n=number(val)
    return f"{n:+.2f}%" if n is not None else "—"

def metric_cards(items):
    parts=[]
    for label,value,detail in items:
        parts.append(f'<div class="research-metric"><div class="metric-caption">{html.escape(str(label))}</div><strong>{html.escape(str(value))}</strong><small>{html.escape(str(detail))}</small></div>')
    st.markdown('<div class="research-metrics">'+"".join(parts)+'</div>',unsafe_allow_html=True)

def pulse(snapshot, retrieved, price_df, companies, source):
    """Quote tiles with independent history only used as explicitly dated sparkline."""
    quotes=[snapshot.get(c,{}) for c in companies]
    valid=[q for q in quotes if number(q.get("price"),True) is not None]
    changes=[number(q.get("change_pct")) for q in valid]
    changes=[v for v in changes if v is not None]
    up=sum(v>0 for v in changes); down=sum(v<0 for v in changes); flat=sum(v==0 for v in changes)
    show_ref="Bundled" in source
    valid_prices=price_df[price_df.Company.isin(companies)] if not price_df.empty else price_df
    count=len(valid)
    note=f"{count} of {len(companies)} provider quotes returned" if count else ("Reference dataset selected" if show_ref else "Provider quotes unavailable")
    st.markdown(f'''<div class="alpha-hero hero-next"{image_bg("city.webp")}>
     <div class="hero-content"><div class="alpha-eyebrow">BIGTECH ALPHA · MARKET OVERVIEW</div>
     <h1>The market,<br><em>in focus.</em></h1>
     <p>Follow technology equities, company fundamentals and market movements in one research workspace.</p>
     <div class="hero-note"><span class="status-dot {'active' if count else ''}"></span>{html.escape(note)}</div></div>
     <div class="hero-aside"><div class="metric-caption">Movement breadth</div><div class="hero-breadth">{up}<span> / </span>{down}</div>
     <div class="breadth-label"><span>Advancing</span><span>Declining</span></div>
     <div class="breadth-track"><i style="width:{100*up/max(len(changes),1):.0f}%"></i><i class="decline" style="width:{100*down/max(len(changes),1):.0f}%"></i></div>
     <small>{len(changes)}/{len(companies)} with known changes · {flat} unchanged</small></div>
    </div>''',unsafe_allow_html=True)
    block_title("Market pulse", "Latest provider quotes · USD" if count else "Quote availability")
    cards=[]
    for co in companies:
        row=snapshot.get(co,{})
        p=number(row.get("price"),True)
        change=number(row.get("change_pct"))
        sub=valid_prices[valid_prices.Company.eq(co)].sort_values("Date").dropna(subset=["Price"]).tail(20) if not valid_prices.empty else pd.DataFrame()
        sign="positive" if change is not None and change>0 else "negative" if change is not None and change<0 else "neutral"
        strength=min(abs(change or 0)/4,1)
        spark=""
        # Avoid mixing unverified reference series with current quotes.
        if not sub.empty and (not show_ref or p is None):
            num=pd.to_numeric(sub.Price,errors="coerce").dropna().to_numpy()
            if len(num)>1 and np.isfinite(num).all():
                lo,hi=num.min(),num.max()
                pts=" ".join(f"{i/(len(num)-1)*100:.1f},{25-(v-lo)/(hi-lo or 1)*21:.1f}" for i,v in enumerate(num))
                spark=f'<svg viewBox="0 0 100 30" aria-label="Recent dated price observations"><polyline points="{pts}" fill="none" stroke="currentColor" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg>'
        if p is not None:
            price=fmt_num(p,"${:,.2f}"); meta=quote_time(row.get("trade_time"))
        elif not sub.empty:
            price=fmt_num(sub.Price.iloc[-1],"${:,.2f}"); meta=f"{'REF' if show_ref else 'DAILY'} · {sub.Date.iloc[-1]:%d %b %Y}"
            change=None;sign="neutral";strength=0
        else:
            price="—";meta="Not available"
        cards.append(f'<div class="alpha-stock {sign}" style="--intensity:{strength:.3f}"><div class="stock-top"><span class="ticker">{NAME_TO_TICKER[co]}</span><span class="stock-sector">{html.escape(SECTOR_MAP[co])}</span></div><b>{html.escape(co)}</b><strong>{price}</strong><div class="alpha-trend {sign}"><span>{change_text(change)}</span>{spark}</div><small>{html.escape(meta)}</small></div>')
    st.markdown('<div class="alpha-stocks">'+''.join(cards)+'</div>',unsafe_allow_html=True)
    if retrieved and count:
        st.caption(f"Yahoo Finance snapshot retrieved {retrieved.astimezone(ET):%d %b %Y, %H:%M:%S %Z}. Quotes may be delayed. Small charts use the latest 20 dated daily observations.")
    else:
        st.caption("When quotes are unavailable, cards show explicitly dated history if available. They never invent a current price or change.")

def performance_lab(price_df, companies, source, sf, key="lab", single=None):
    """Compare any two companies and an optional benchmark on common dates."""
    if len(companies)<2 and single is None:
        st.info("Choose at least two companies in your watchlist.");return
    if price_df.empty:
        st.info("Price observations are unavailable for this source.");return
    block_title("Performance lab","Rebased on the same observation dates")
    if single is None:
        c1,c2,c3=st.columns([1,1,1])
        a=c1.selectbox("Company A",companies,key=f"{key}_a")
        other=[c for c in companies if c!=a]
        b=c2.selectbox("Company B",other,key=f"{key}_b")
        selected=[a,b]
        bench=c3.selectbox("Benchmark",["None","QQQ","SPY"],index=1 if "Yahoo" in source else 0,key=f"{key}_benchmark")
    else:
        selected=[single]
        bench=st.selectbox("Benchmark",["None","QQQ","SPY"],index=1 if "Yahoo" in source else 0,key=f"{key}_benchmark")
    window=st.radio("Date window",list(WINDOWS),index=3,horizontal=True,key=f"{key}_window",label_visibility="collapsed")
    frame=price_df
    if bench!="None":
        if "Yahoo" not in source:
            st.info("Benchmark comparison requires provider history; reference data is kept separate.")
        else:
            from provider import benchmark_history
            bf=benchmark_history(bench)
            if bf is not None and not bf.empty:
                candidate=pd.concat([frame,bf],ignore_index=True)
                if len(aligned_history(candidate,selected+[bench],WINDOWS[window]))>=2:
                    frame=candidate;selected=selected+[bench]
                else:
                    st.info(f"Not enough shared dates with {bench}; showing company history only.")
            else:
                st.info(f"{bench} history is unavailable; showing company history only.")
    paired=aligned_history(frame,selected,WINDOWS[window])
    if len(paired)<2:
        st.info("Insufficient overlapping valid observations.");return
    indexed=paired/paired.iloc[0]*100
    stats=[(co,fmt_num(series_stats(paired[co])["return_pct"],"{:+.2f}%"),"Period return") for co in selected]
    metric_cards(stats)
    fig=go.Figure()
    for co in selected:
        fig.add_scatter(x=indexed.index,y=indexed[co],name=co,mode="lines",line=dict(color=COLORS.get(co,"#c1b1ff"),width=2.8,dash="dot" if co==bench else "solid"),
                        hovertemplate="%{x|%d %b %Y}<br>Index %{y:.2f}<extra></extra>")
    fig.add_hline(y=100,line_dash="dot",line_color="#67768b")
    sf(fig,360).update_layout(yaxis_title="Rebased value (100)",hovermode="x unified")
    st.plotly_chart(fig,width="stretch",config={"displayModeBar":False},key=f"{key}_chart")
    st.caption(f"{paired.index[0]:%d %b %Y} – {paired.index[-1]:%d %b %Y} · {len(paired)} shared observations · {source}. Provider history is adjusted for corporate actions; QQQ/SPY are ETF proxies, not index values.")
    stats_df=pd.DataFrame([{"Series":co,**series_stats(paired[co])} for co in selected])
    st.dataframe(stats_df,hide_index=True,width="stretch",column_config={"return_pct":st.column_config.NumberColumn("Period return (%)",format="%.2f"),"volatility_pct":st.column_config.NumberColumn("Annualised volatility (%)",format="%.2f"),"drawdown_pct":st.column_config.NumberColumn("Max drawdown (%)",format="%.2f")})
    st.download_button("Export aligned returns",indexed.to_csv().encode(),file_name="bigtech-aligned-performance.csv",mime="text/csv",key=f"{key}_download")

def financial_projection(df, azimuth, elevation, sf):
    """Orthographic 3D projection drawn with SVG Scatter traces (no WebGL)."""
    columns=["Revenue ($B)","Net margin (%)","Current market cap ($B)"]
    values=df[columns].to_numpy(dtype=float)
    low=np.minimum(values.min(axis=0),0.)
    high=np.maximum(values.max(axis=0),0.)
    span=np.where(high>low,high-low,1.)
    scaled=(values-low)/span
    az,el=np.deg2rad([azimuth,elevation])
    def project(points):
        x,y,z=(np.asarray(points,dtype=float)-.5).T
        depth=x*np.sin(az)+y*np.cos(az)
        return x*np.cos(az)-y*np.sin(az), z*np.cos(el)-depth*np.sin(el)
    fig=go.Figure()
    def segment(a,b,color,width=1,dash="solid"):
        px,py=project([a,b])
        fig.add_scatter(x=px,y=py,mode="lines",line=dict(color=color,width=width,dash=dash),
                        hoverinfo="skip",showlegend=False)
    # The grid and frame are projections of the same normalized three-axis cube.
    for a in np.linspace(0,1,6):
        segment((a,0,0),(a,1,0),"#26364a")
        segment((0,a,0),(1,a,0),"#26364a")
    for axis in range(3):
        others=[i for i in range(3) if i!=axis]
        for u in (0,1):
            for v in (0,1):
                a=[0.,0.,0.];a[others[0]]=u;a[others[1]]=v
                b=a.copy();b[axis]=1.
                segment(a,b,"#46556b",1)
    axis_colors=["#8abde2","#60d2ad","#d7b779"]
    axis_names=["Revenue","Net margin","Latest market cap"]
    for axis,(name,color) in enumerate(zip(axis_names,axis_colors)):
        vertex=np.zeros(3);vertex[axis]=1.
        segment((0,0,0),vertex,color,2.5)
        labelpos=vertex*1.12
        px,py=project([labelpos])
        suffix="%" if axis==1 else "B"
        prefix="" if axis==1 else "$"
        fig.add_annotation(x=px[0],y=py[0],text=f"<b>{name}</b><br>{prefix}{low[axis]:,.0f}{suffix} – {prefix}{high[axis]:,.0f}{suffix}",
                           showarrow=False,font=dict(color=color,size=11),align="center")
    px,py=project(scaled)
    # Depth is used only to order visual marks, not to derive financial values.
    order=np.argsort(scaled[:,0]*np.sin(az)+scaled[:,1]*np.cos(az))[::-1]
    for i in order:
        co=df.Company.iloc[i];point=scaled[i]
        segment((point[0],point[1],0),point,COLORS[co],1,"dot")
    fig.add_scatter(x=px[order],y=py[order],mode="markers+text",text=df.Company.iloc[order],
                    textposition="top center",textfont=dict(size=12,color="#edf2fa"),
                    marker=dict(size=12,color=[COLORS[c] for c in df.Company.iloc[order]],line=dict(width=1.5,color="#edf2fa")),
                    customdata=np.column_stack([df["Fiscal year"].to_numpy(),values])[order],
                    hovertemplate="<b>%{text}</b><br>FY %{customdata[0]:.0f}<br>Revenue $%{customdata[1]:,.1f}B<br>Margin %{customdata[2]:.1f}%<br>Latest cap $%{customdata[3]:,.0f}B<extra></extra>")
    sf(fig,440,False).update_layout(xaxis=dict(visible=False,range=[-1.25,1.25],fixedrange=True),
        yaxis=dict(visible=False,range=[-1.10,1.10],fixedrange=True,scaleanchor="x",scaleratio=1),
        margin=dict(l=12,r=12,t=12,b=12),hovermode="closest")
    return fig

def landscape(annual,snapshot,companies,sf):
    block_title("Financial landscape","Business scale, profit margin and latest valuation")
    cols=[]
    for co in companies:
        s=annual[annual.Company.eq(co)].sort_values("Year").dropna(subset=["Revenue_B","NetIncome_B"])
        if s.empty: continue
        r=s.iloc[-1]; rev=number(r.Revenue_B,True); ni=number(r.NetIncome_B)
        cap=number(snapshot.get(co,{}).get("marketCap_B"),True)
        if rev and ni is not None:
            cols.append({"Company":co,"Fiscal year":int(r.Year),"Revenue ($B)":rev,"Net margin (%)":ni/rev*100,"Current market cap ($B)":cap})
    if not cols:
        st.info("Reported annual revenue and income are required for this view.")
        return
    frame=pd.DataFrame(cols)
    view=st.radio("View",["2D","3D"],horizontal=True,key="landscape_view",label_visibility="collapsed")
    if view=="3D" and frame["Current market cap ($B)"].notna().sum()>=2:
        df=frame.dropna(subset=["Current market cap ($B)"])
        c1,c2=st.columns(2)
        az=c1.slider("Rotation",0,360,35,5,key="landscape_azimuth",format="%d°")
        el=c2.slider("Tilt",10,70,25,5,key="landscape_elevation",format="%d°")
        fig=financial_projection(df,az,el,sf)
        st.caption("Rotate or tilt the 3D projection. Each axis has its own scale; hover over a company for exact figures.")
    else:
        if view=="3D": st.info("3D needs current market cap for at least two companies; showing 2D.")
        maxcap=frame["Current market cap ($B)"].max()
        sizes=[15+27*math.sqrt(v/maxcap) if pd.notna(v) and pd.notna(maxcap) and maxcap>0 else 15 for v in frame["Current market cap ($B)"]]
        fig=go.Figure(go.Scatter(x=frame["Revenue ($B)"],y=frame["Net margin (%)"],mode="markers+text",text=frame.Company,textposition="top center",
              marker=dict(size=sizes,color=[COLORS[c] for c in frame.Company],opacity=.9,line=dict(width=1,color="#e5edf5")),
              customdata=frame["Fiscal year"],hovertemplate="<b>%{text}</b><br>FY %{customdata}<br>Revenue $%{x:.1f}B<br>Margin %{y:.1f}%<extra></extra>"))
        sf(fig,390,False).update_layout(xaxis_title="Fiscal-year revenue ($B)",yaxis_title="Net profit margin (%)")
    st.plotly_chart(fig,width="stretch",config={"displayModeBar":True,"displaylogo":False},key="landscape_chart")
    st.caption("Revenue and margin are from the latest available fiscal statement for each company (years can differ). Current valuation is from the provider snapshot, not a fiscal-year-end value.")
    with st.expander("View underlying figures"):
        st.dataframe(frame,hide_index=True,width="stretch")

def render_research(price_df,annual,quarterly,snapshot,companies,sources,sf,allow_external=True):
    st.markdown(f'''<div class="research-hero"{image_bg("sculpture.webp")}><div class="alpha-eyebrow">COMPANY RESEARCH</div><h1>Zoom into the business.</h1><p>Explore performance, reported financials and primary-source filings.</p></div>''',unsafe_allow_html=True)
    company=st.selectbox("Choose a company",companies,key="research_company")
    ticker=NAME_TO_TICKER[company]
    data=snapshot.get(company,{})
    price=number(data.get("price"),True)
    st.markdown(f'<div class="company-title"><span class="ticker">{ticker}</span><h2>{html.escape(company)}</h2><span>{html.escape(SECTOR_MAP[company])}</span></div>',unsafe_allow_html=True)
    metric_cards([("Latest quote",fmt_num(price,"${:,.2f}"),quote_time(data.get("trade_time")) if price is not None else "Unavailable"),
                  ("Market cap",fmt_num(data.get("marketCap_B"),"${:,.1f}B"),"Latest provider snapshot"),
                  ("TTM revenue",fmt_num(data.get("revenue_B"),"${:,.1f}B"),"Trailing 12 months"),
                  ("Trailing P/E",fmt_num(data.get("peRatio"),"{:,.1f}×"),"Price to earnings")])
    c1,c2=st.columns(2)
    c1.link_button("SEC filings · primary source",f"https://www.sec.gov/edgar/browse/?CIK={SEC_CIK[company]}&owner=exclude",width="stretch")
    c2.link_button("Yahoo Finance · symbol page",f"https://finance.yahoo.com/quote/{ticker}/",width="stretch")
    t1,t2,t3,t4=st.tabs(["Price & benchmark","Reported financials","SEC annual filings","Earnings & news"])
    with t1:
        performance_lab(price_df,companies,sources[2],sf,key="research_lab",single=company)
    with t2:
        st.caption(f"Annual: {sources[0]} · Quarterly: {sources[1]}")
        mode=st.radio("Financial period",["Annual","Quarterly"],horizontal=True,key="research_period")
        frame,date=(annual,"Year") if mode=="Annual" else (quarterly,"Quarter")
        f=frame[frame.Company.eq(company)].sort_values(date)
        if f.empty:
            st.info("No reported observations available for the selected company.")
        else:
            fig=go.Figure()
            fig.add_bar(x=f[date],y=f.Revenue_B,name="Revenue",marker_color="#8abde2")
            fig.add_bar(x=f[date],y=f.NetIncome_B,name="Net income",marker_color="#60d2ad")
            sf(fig,350).update_layout(barmode="group",yaxis_title="USD billions")
            st.plotly_chart(fig,width="stretch",key="research_earnings",config={"displayModeBar":False})
            keep=[date]+(["FiscalEnd"] if "FiscalEnd" in f else [])+["Revenue_B","NetIncome_B"]
            st.dataframe(f[keep],hide_index=True,width="stretch")
            st.download_button("Export financial statements",f.to_csv(index=False).encode(),file_name=f"{ticker}-financials.csv",mime="text/csv")
    with t3:
        if allow_external:annual_sec_panel(company,sf)
        else:st.info("Switch from bundled reference mode to use SEC data.")
    with t4:
        if allow_external:events_panel(company)
        else:st.info("Switch from bundled reference mode to load provider events.")

def render_sources(annual,quarterly,prices,sources,snapshot,companies,retrieved):
    st.markdown('<div class="page-title">Data observatory</div>',unsafe_allow_html=True)
    st.write("Check where every dataset comes from, the number of observations and the latest available date.")
    metric_cards([("Annual",sources[0],f"{annual.Company.nunique()}/8 companies"),
                  ("Quarterly",sources[1],f"{quarterly.Company.nunique()}/8 companies"),
                  ("Price history",sources[2],f"{prices.Company.nunique()}/8 companies")])
    for title,df,date,source in zip(("Annual financials","Quarterly financials","Price history"),(annual,quarterly,prices),("FiscalEnd" if "FiscalEnd" in annual else "Year","Quarter","Date"),sources):
        block_title(title,source)
        st.dataframe(dated_coverage(df,companies,date),hide_index=True,width="stretch")
    block_title("Quote timestamps","Yahoo Finance")
    result=[{"Company":c,"Quote":fmt_num(snapshot.get(c,{}).get("price"),"${:,.2f}"),"Provider trade time":quote_time(snapshot.get(c,{}).get("trade_time"))} for c in companies]
    st.dataframe(pd.DataFrame(result),hide_index=True,width="stretch")
    if retrieved: st.caption(f"Snapshot retrieved {retrieved.astimezone(ET):%d %b %Y %H:%M:%S %Z}.")
    st.info("Yahoo Finance through yfinance is a research feed, not a guaranteed real-time licensed exchange feed. Bundled reference values are unverified and are never mixed into a provider dataset. Official company filings are available in Company research.")
    st.link_button("yfinance documentation","https://ranaroussi.github.io/yfinance/")
    st.link_button("SEC EDGAR public filings","https://www.sec.gov/edgar/search/")

"""
Page 5 — Deep Analytics
Three tabs: Correlation matrix, Revenue vs MCap regression,
YoY revenue growth factor analysis.

Public API:
    render_da(ann_df, price_df, sel_companies, year_range, COLORS, PL, sec, sf)
"""

import streamlit as st
import pandas as pd
import numpy as np
import plotly.graph_objects as go
from scipy import stats as scipy_stats


def render_da(ann_df, price_df, sel_companies, year_range, COLORS, PL, sec, sf, snapshot=None):
    ann_f = ann_df[
        (ann_df['Company'].isin(sel_companies)) &
        (ann_df['Year'].between(*year_range))
    ]
    p_f = price_df[
        (price_df['Company'].isin(sel_companies)) &
        (price_df['Date'].dt.year.between(*year_range))
    ]

    tab1, tab2, tab3 = st.tabs(["Correlation", "Valuation relationship", "Revenue growth"])

    with tab1:
        sec("Price Return Correlation Matrix", f"{year_range[0]}–{year_range[1]}")
        pivot = p_f.pivot_table(
            index='Date', columns='Company', values='Price')
        pivot = pivot.dropna()
        if len(pivot) > 5:
            corr = pivot.pct_change().dropna().corr()
            fig  = go.Figure(go.Heatmap(
                z=corr.values,
                x=corr.columns.tolist(),
                y=corr.index.tolist(),
                colorscale=[[0, '#f87171'], [0.5, '#1e293b'], [1, '#34d399']],
                zmin=-1, zmax=1,
                text=corr.round(2).values,
                texttemplate='%{text}',
                hovertemplate='%{y} × %{x}<br>r = %{z:.3f}<extra></extra>',
            ))
            sf(fig, 420, legend=False).update_layout(
                title=dict(text="Daily Return Correlation", font=dict(size=13, color='#94a3b8')))
            st.plotly_chart(fig, width="stretch", config={'displayModeBar': False})
        else:
            st.info("Not enough price data for correlation analysis.")

    with tab2:
        sec("TTM revenue vs current market cap")
        from market_core import number
        rows=[]
        for co in sel_companies:
            q=(snapshot or {}).get(co,{})
            rev=number(q.get("revenue_B"),True);cap=number(q.get("marketCap_B"),True)
            if rev is not None and cap is not None: rows.append((co,rev,cap))
        if len(rows)>=3 and len(set(x[1] for x in rows))>=2:
            x=np.array([r[1] for r in rows]);y=np.array([r[2] for r in rows])
            slope, intercept, r, p_val, _=scipy_stats.linregress(x,y)
            xx=np.linspace(x.min(),x.max(),80)
            fig=go.Figure(go.Scatter(x=x,y=y,text=[r[0] for r in rows],mode="markers+text",textposition="top center",marker=dict(size=12,color=[COLORS[r[0]] for r in rows]),name="Selected companies"))
            fig.add_scatter(x=xx,y=slope*xx+intercept,mode="lines",line=dict(dash="dot",color="#a8d9fe"),name=f"Descriptive fit · R²={r*r:.2f}")
            sf(fig,400).update_layout(xaxis_title="TTM revenue ($B)",yaxis_title="Latest market cap ($B)")
            st.plotly_chart(fig,width="stretch",config={"displayModeBar":False})
            st.caption(f"Yahoo Finance snapshot · {len(rows)} companies · cross-sectional relationship, not a forecast or historical regression.")
        else:
            st.info("Current provider revenue and market cap are required for at least three companies.")
    with tab3:
        sec("YoY Revenue Growth Rates", f"{year_range[0]}–{year_range[1]}")
        growth_rows = []
        for co in sel_companies:
            sub = ann_df[ann_df['Company'] == co].sort_values('Year').copy()
            if len(sub) < 2:
                continue
            sub['YoY_Growth'] = sub['Revenue_B'].pct_change(fill_method=None).where(sub['Year'].diff().eq(1)) * 100
            for _, row in sub.iterrows():
                if pd.notna(row['YoY_Growth']) and year_range[0] <= row['Year'] <= year_range[1]:
                    growth_rows.append({
                        'Company':    co,
                        'Year':       int(row['Year']),
                        'YoY_Growth': round(row['YoY_Growth'], 1),
                    })
        if growth_rows:
            gdf = pd.DataFrame(growth_rows)
            fig = go.Figure()
            for co in sel_companies:
                sub = gdf[gdf['Company'] == co]
                if sub.empty:
                    continue
                fig.add_trace(go.Bar(
                    x=sub['Year'], y=sub['YoY_Growth'], name=co,
                    marker_color=COLORS.get(co, '#818cf8'), opacity=0.85,
                    hovertemplate=f'<b>{co}</b> %{{x}}<br>Growth: %{{y:.1f}}%<extra></extra>',
                ))
            fig.update_layout(barmode='group')
            sf(fig, 360).update_layout(
                title=dict(text="YoY Revenue Growth (%)", font=dict(size=13, color='#94a3b8')),
                yaxis_title="Growth %",
            )
            st.plotly_chart(fig, width="stretch", config={'displayModeBar': False})
        else:
            st.info("Not enough data for YoY growth analysis.")

"""
Page 1 — Command Center
Renders the hero banner, KPI tiles, and four overview charts.

Public API:
    render_cc(ann_df, q_df, price_df, fund_df, sel_companies,
              year_range, COMMON_LATEST_YEAR, COLORS, PL, helpers)
"""

import streamlit as st
import pandas as pd
import numpy as np
import plotly.graph_objects as go
import plotly.express as px


def render_cc(
    ann_df, q_df, price_df, fund_df,
    sel_companies, year_range,
    COMMON_LATEST_YEAR, COLORS, PL,
    sec, sf, hex_to_rgba, get_latest_slice, best_common_year,
):
    from scipy import stats as scipy_stats

    ann_f = ann_df[
        (ann_df['Company'].isin(sel_companies)) &
        (ann_df['Year'].between(*year_range))
    ]
    q_f = q_df[
        (q_df['Company'].isin(sel_companies)) &
        (q_df['Quarter'].dt.year.between(*year_range))
    ]
    p_f = price_df[
        (price_df['Company'].isin(sel_companies)) &
        (price_df['Date'].dt.year.between(*year_range))
    ]

    from design import fmt_num
    latest_sl, lyr = get_latest_slice(ann_f, sel_companies)
    observed = latest_sl.dropna(subset=["Revenue_B"])
    total_rev = observed["Revenue_B"].sum(min_count=1)
    net_income = latest_sl["NetIncome_B"].sum(min_count=1)
    caps = fund_df[fund_df["Company"].isin(sel_companies)].copy() if not fund_df.empty and "Company" in fund_df else pd.DataFrame()
    if "marketCap_B" in caps:
        caps = caps[caps["marketCap_B"].gt(0)]
    else:
        caps = pd.DataFrame()
    cap_total = caps["marketCap_B"].sum(min_count=1) if not caps.empty else np.nan
    lead = observed.loc[observed["Revenue_B"].idxmax(), "Company"] if not observed.empty else "—"
    total_str = fmt_num(total_rev, "${:,.1f}B")
    net_str = fmt_num(net_income, "${:,.1f}B")
    cap_str = fmt_num(cap_total, "${:,.0f}B")
    rev_coverage = f"FY {lyr} · {len(observed)}/{len(sel_companies)} companies"
    st.markdown(f"""
    <div class="kpi-row">
      <div class="kpi"><div class="kpi-stripe"></div><div class="kpi-label">Revenue reported</div><div class="kpi-val">{total_str}</div><div class="kpi-sub">{rev_coverage}</div></div>
      <div class="kpi"><div class="kpi-stripe"></div><div class="kpi-label">Net income reported</div><div class="kpi-val">{net_str}</div><div class="kpi-sub">FY {lyr} · {latest_sl['NetIncome_B'].notna().sum()}/{len(sel_companies)} companies</div></div>
      <div class="kpi"><div class="kpi-stripe"></div><div class="kpi-label">Highest reported revenue</div><div class="kpi-val">{lead}</div><div class="kpi-sub">{rev_coverage}</div></div>
      <div class="kpi"><div class="kpi-stripe"></div><div class="kpi-label">Latest market cap subtotal</div><div class="kpi-val">{cap_str}</div><div class="kpi-sub">Yahoo Finance · {len(caps)}/{len(sel_companies)} companies</div></div>
    </div>""", unsafe_allow_html=True)

    sec("Revenue Race & Market Cap", f"{year_range[0]}–{year_range[1]}")
    c1, c2 = st.columns(2)
    with c1:
        fig = go.Figure()
        for co in sel_companies:
            sub = q_f[q_f['Company'] == co].sort_values('Quarter')
            if sub.empty:
                continue
            fig.add_trace(go.Scatter(
                x=sub['Quarter'], y=sub['Revenue_B'], name=co, mode='lines',
                line=dict(color=COLORS.get(co, '#818cf8'), width=2.5),
                hovertemplate=f'<b>{co}</b><br>%{{x|%b %Y}}<br>${{y:.1f}}B<extra></extra>',
            ))
        sf(fig, 350).update_layout(
            title=dict(text="Quarterly Revenue ($B)", font=dict(size=13, color='#94a3b8')),
            yaxis_title="Revenue ($B)",
        )
        st.plotly_chart(fig, width="stretch", config={'displayModeBar': False})
    with c2:
        if not ann_f.empty and ann_f['MarketCap_B'].notna().any():
            mc_data = ann_f.pivot_table(
                index='Year', columns='Company', values='MarketCap_B', aggfunc='first'
            )
            fig = go.Figure()
            for co in [c for c in sel_companies if c in mc_data.columns]:
                fig.add_trace(go.Bar(
                    x=mc_data.index, y=mc_data[co], name=co,
                    marker_color=COLORS.get(co, '#818cf8'), opacity=0.88,
                    hovertemplate=f'<b>{co}</b> %{{x}}<br>${{y:,.0f}}B<extra></extra>',
                ))
            fig.update_layout(barmode='group')
            sf(fig, 350).update_layout(
                title=dict(text="Market Cap by Year ($B)", font=dict(size=13, color='#94a3b8')),
                yaxis_title="Market Cap ($B)",
            )
            st.plotly_chart(fig, width="stretch", config={'displayModeBar': False})
        else:
            st.info("Historical market capitalisation is unavailable from the provider. Current market cap is not substituted for earlier years.")

    sec("Stock Returns & Profitability", f"{year_range[0]}–{year_range[1]}")
    c1, c2 = st.columns([3, 2])
    with c1:
        fig = go.Figure()
        for co in sel_companies:
            sub = p_f[p_f['Company'] == co].sort_values('Date')
            if sub.empty or sub['Price'].iloc[0] == 0:
                continue
            base = sub['Price'].iloc[0]
            fig.add_trace(go.Scatter(
                x=sub['Date'], y=sub['Price'] / base * 100, name=co, mode='lines',
                line=dict(color=COLORS.get(co, '#818cf8'), width=2),
                hovertemplate=f'<b>{co}</b><br>%{{x|%b %Y}}<br>%{{y:.0f}}<extra></extra>',
            ))
        fig.add_hline(y=100, line_dash='dot', line_color='rgba(255,255,255,0.1)')
        sf(fig, 340).update_layout(
            title=dict(text="Normalised Stock Performance (Base=100)", font=dict(size=13, color='#94a3b8')),
            yaxis_title="Indexed Return",
        )
        st.plotly_chart(fig, width="stretch", config={'displayModeBar': False})
    with c2:
        margin_sl, m_yr = get_latest_slice(ann_f, sel_companies)
        if not margin_sl.empty:
            margin_sl = margin_sl.copy()
            margin_sl['Margin'] = (
                margin_sl['NetIncome_B'] /
                margin_sl['Revenue_B'].replace(0, np.nan) * 100
            ).round(1)
            margin_sl = margin_sl.sort_values('Margin')
            fig = go.Figure(go.Bar(
                x=margin_sl['Margin'], y=margin_sl['Company'], orientation='h',
                marker=dict(
                    color=margin_sl['Margin'],
                    colorscale=[[0, '#f87171'], [0.4, '#fb923c'], [1, '#34d399']],
                    line=dict(width=0),
                ),
                text=[f"{v:.1f}%" for v in margin_sl['Margin']], textposition='outside',
                hovertemplate='<b>%{y}</b><br>Margin: %{x:.1f}%<extra></extra>',
            ))
            sf(fig, 340, legend=False).update_layout(
                title=dict(text=f"Net Profit Margin {m_yr}", font=dict(size=13, color='#94a3b8')),
                xaxis_title="Net Margin %",
            )
            st.plotly_chart(fig, width="stretch", config={'displayModeBar': False})
        else:
            st.info("No margin data available for the selected filters.")

    sec("Revenue Distribution & Headcount", f"{year_range[0]}–{year_range[1]}")
    c1, c2 = st.columns(2)
    with c1:
        treemap_sl, t_yr = get_latest_slice(ann_f, sel_companies)
        if not treemap_sl.empty and 'Sector' in treemap_sl.columns and treemap_sl['NetIncome_B'].notna().any():
            treemap_sl = treemap_sl.dropna(subset=['Sector','Revenue_B','NetIncome_B'])
            treemap_sl = treemap_sl[treemap_sl['Revenue_B'] > 0]
            fig = px.treemap(
                treemap_sl, path=['Sector', 'Company'], values='Revenue_B',
                color='NetIncome_B',
                color_continuous_scale=[[0, '#f87171'], [0.5, '#1e293b'], [1, '#34d399']],
                hover_data={'Revenue_B': ':.1f', 'NetIncome_B': ':.1f'},
            )
            fig.update_traces(
                textfont_size=13, textfont_color='#e2e8f0',
                hovertemplate='<b>%{label}</b><br>Revenue: $%{value:.1f}B<extra></extra>',
            )
            fig.update_layout(
                **PL, height=330,
                title=dict(text=f"Revenue Treemap {t_yr}", font=dict(size=13, color='#94a3b8')),
                coloraxis_showscale=False,
            )
            st.plotly_chart(fig, width="stretch", config={'displayModeBar': False})
        else:
            st.info("Sector data not available in current dataset.")
    with c2:
        emp_sl, e_yr = get_latest_slice(ann_f, sel_companies)
        if not emp_sl.empty and emp_sl['Employees_K'].notna().any():
            emp_sl = emp_sl.copy()
            emp_sl['RevPerEmp'] = (
                emp_sl['Revenue_B'] * 1e9 /
                (emp_sl['Employees_K'].replace(0, np.nan) * 1e3) / 1e6
            ).round(2)
            emp_sl = emp_sl.sort_values('RevPerEmp')
            fig = go.Figure(go.Bar(
                x=emp_sl['RevPerEmp'], y=emp_sl['Company'], orientation='h',
                marker=dict(
                    color=[COLORS.get(c, '#818cf8') for c in emp_sl['Company']],
                    line=dict(width=0),
                ),
                text=[f"${v:.2f}M" for v in emp_sl['RevPerEmp']], textposition='outside',
                hovertemplate='<b>%{y}</b><br>$%{x:.2f}M per employee<extra></extra>',
            ))
            sf(fig, 330, legend=False).update_layout(
                title=dict(text=f"Revenue per Employee {e_yr} ($M)", font=dict(size=13, color='#94a3b8')),
                xaxis_title="$M per Employee",
            )
            st.plotly_chart(fig, width="stretch", config={'displayModeBar': False})
        else:
            st.info("No employee data available for the selected filters.")

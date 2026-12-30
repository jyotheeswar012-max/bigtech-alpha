# BigTech Alpha architecture

```mermaid
flowchart LR
  U[Researcher] --> S[Streamlit workspace]
  S --> C[Bounded cached provider adapters]
  C --> Y[Yahoo Finance / yfinance]
  S --> E[On-demand SEC company facts]
  C --> P[Observed market history]
  P --> R[Historical rule and benchmark calculations]
  E --> F[Annual filed USD facts]
  Y --> N[On-demand earnings and news metadata]
  R --> V[Charts and CSV]
  F --> V
  N --> V
  S --> O[Data observatory]
```

The quote cache, actual filing dates, shared-date performance and historical backtest are separate datasets. SEC XBRL annual facts are never blended with Yahoo data. Missing values stay missing. News links open the original publication. Reference mode remains offline with no external event fetches. There is no financial transaction or recommendation service.

## Version 2 architecture (parallel deployment)
- Vercel: Next.js App Router/React frontend; same-origin allowlisted server-side API proxy, no client-side service credential, responsive data visualizations.
- Railway: FastAPI/Uvicorn single-worker container with bounded in-process provider cache and request limits; Python market calculations reused from `market_core.py`, `research_core.py`, `sec_core.py` and `live_data.py`.
- Streamlit: existing deployment still supported and shares pure analytics with the new service.
- CI: independent full-stack build, backend contract tests and desktop/mobile browser checks with isolated fixtures. Existing Streamlit tests remain unchanged.
- Free service may sleep and caches are per-process; there is no persistent market database. New hosting requires the owner's connected accounts and verified provider responses.

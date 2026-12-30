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

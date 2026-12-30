# BigTech Alpha

A research workspace for Apple, Microsoft, Alphabet, Amazon, Meta, NVIDIA, Tesla and Netflix.

**[Open BigTech Alpha — live website](https://bigtech-alpha.vercel.app)**

BigTech Alpha 2.0 is live on Vercel (Next.js frontend) with a Railway-hosted FastAPI backend. Production deployments track `fullstack-v2`; see the [deployment guide](DEPLOYMENT.md) for architecture, configuration and local development. The original Streamlit implementation is retained for reference.

## Legacy Streamlit workspace

- **Overview:** validated quote snapshots, movement breadth, dated sparklines and the performance lab with a QQQ/SPY benchmark.
- **Market quotes:** provider trade timestamps when available, quote refresh, candlesticks and volume.
- **Company research:** individual quotes and TTM fundamentals, benchmark comparison, annual/quarterly statements, on-demand SEC EDGAR XBRL annual facts, upcoming provider earnings dates and publisher news links.
- **Stock performance:** moving averages, Bollinger bands, risk and return statistics, plus historical long/cash moving-average backtests.
- **Revenue & earnings:** reported annual and quarterly financial statements.
- **Company comparison:** interactive 2D or 3D financial landscape, revenue and profitability.
- **Risk & analytics:** common-date correlation, descriptive current valuation relationship and consecutive-year revenue growth.
- **Data insights:** transparent descriptive statistics, not a generative AI system.
- **Data observatory:** coverage and observation dates per company and source.

## Data and accuracy

The default **Provider only** mode requests Yahoo Finance through yfinance. If data is unavailable, it stays unavailable rather than substituting a reference dataset. Automatic mode can use the existing bundled reference dataset only when an entire provider dataset is unavailable, explicitly labelled. Reference mode is offline. The bundled CSV figures have not been independently validated.

Quotes use the regular-market price if returned, validate currency and numeric values, preserve missing fields, and display actual provider trade time if present. The retrieval timestamp is separate. Quotes and current fundamentals share a 60-second cache; daily histories and the combined dataset use up to 10 minutes; statements are cached separately. Requests use bounded concurrency. Quotes may be delayed and yfinance is an unofficial research tool, not a licensed real-time exchange feed. Review data rights and use licensed feeds for commercial redistribution.

Price comparisons require overlapping observed dates, never forward-fill missing prices, and use adjusted provider history. QQQ and SPY are ETF proxies rather than index values. Annual reports retain actual fiscal end dates; no TTM figure is re-labelled as an annual filing and no current market capitalisation or headcount is applied to past years. The 3D view combines fiscal-year revenue and margin with separately labelled latest valuation. Both views work without WebGL: the 3D projection has rotation and tilt controls, independent axis scales, exact-value hover labels and an underlying data table.

Primary-source SEC links open original company filings. Company research includes a separate on-demand SEC annual XBRL panel; actual fiscal start/end, filing date, accession, unit and selected concept are validated. No quarterly/TTM figure is relabeled annual; net income needs a matching accession and period. Dates and original filing links are shown. See [SEC fair-access guidance](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data). Set `SEC_USER_AGENT` to the app name and a monitored contact email for a production deployment. The default identifies the public project contact URL. SEC may limit or reject a request; no data is fabricated or fetched through alternate routes.

Earnings estimates and news article metadata are loaded on demand from Yahoo Finance. The strategy lab is an educational long/cash moving-average rule with next-observed-close execution, explicit trading friction, benchmark buy-and-hold, warm-up and no future data. It excludes taxes and interest; there is no order placement. No paid providers are required for the demo.

The two banner images are generated illustrations, not photos of identified exchanges. BigTech Alpha is for research and education, not a brokerage or a recommendation service.

## Run

```bash
python -m pip install -r requirements.txt
streamlit run nexus.py
```

## Tests

```bash
python -m pip install pytest==9.2.0 playwright
python -m pytest
python tests/smoke_app.py
python tests/smoke_provider.py
python -m playwright install chromium
python tests/browser_smoke.py
```

Exact Python dependency versions are locked in requirements.txt. See [security review](SECURITY.md), [architecture](ARCHITECTURE.md), GitHub quality checks and scheduled live-provider checks.

MIT License · Jyotheeswar Reddy.

## BigTech Alpha 2.0 (production workspace)

The new `frontend/` Next.js app and standalone `api/` FastAPI service run in parallel with the original Streamlit dashboard. See [deployment guide](DEPLOYMENT.md) for Vercel + Railway setup, environment variables, free-plan limitations and the cutover checklist. The [Vercel production website](https://bigtech-alpha.vercel.app) is deployed and verified; the Railway API provides the live provider data. The original Streamlit deployment is retained separately as a fallback.

The new workspace is strictly provider-only (no bundled reference data). The API exposes a fixed symbol set, bounded request concurrency, short in-process caches and explicit missing-data states. The UI shows **dated adjusted daily closes** separately from optional delayed provider quotes, and shares SEC validation, price alignment and historical rule calculations with the original app.

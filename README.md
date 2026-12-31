<p align="center">
  <a href="https://bigtech-alpha.vercel.app/">
    <img src="docs/readme/hero.svg" alt="BigTech Alpha — see the market, understand the move. Eight-company technology equity universe." width="100%" />
  </a>
</p>

<h1 align="center">BigTech Alpha</h1>

<p align="center"><strong>A market-research workspace built around the question that matters first: what moved, by how much, and what deserves a closer look?</strong></p>

<p align="center">
  <a href="https://bigtech-alpha.vercel.app/"><strong>Open the live workspace</strong></a>
  · <a href="#explore-the-workspace">Explore the features</a>
  · <a href="#how-it-works">Architecture</a>
  · <a href="#run-locally">Run locally</a>
</p>

<p align="center">
  <a href="https://github.com/jyotheeswar012-max/bigtech-alpha/actions/workflows/fullstack-quality.yml"><img alt="Full-stack quality workflow" src="https://github.com/jyotheeswar012-max/bigtech-alpha/actions/workflows/fullstack-quality.yml/badge.svg?branch=fullstack-v2" /></a>
  <a href="https://github.com/jyotheeswar012-max/bigtech-alpha/actions/workflows/live-health.yml"><img alt="Live provider checks workflow" src="https://github.com/jyotheeswar012-max/bigtech-alpha/actions/workflows/live-health.yml/badge.svg?branch=fullstack-v2" /></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-17443D?style=flat-square" /></a>
</p>

---

## A research terminal, without the noise

Market data is plentiful. Turning it into a coherent research workflow is harder: prices, filings, risk metrics and event headlines are often scattered across different tools. BigTech Alpha brings these workflows together in a responsive, data-first interface for **Apple, Microsoft, Alphabet, Amazon, Meta, NVIDIA, Tesla and Netflix**.

Start with the latest observed daily moves, compare an equity against QQQ or SPY, then investigate the financial evidence behind it. The app does not assign a speculative explanation to a price movement.

| **8** technology equities | **8** research views | **6** comparison periods | **2** data-source families |
|:---:|:---:|:---:|:---:|
| AAPL · MSFT · GOOGL · AMZN · META · NVDA · TSLA · NFLX | Overview to Data Status | 1M · 3M · 6M · 1Y · 3Y · 5Y | Yahoo Finance · SEC EDGAR |

[![Dark-theme BigTech Alpha Overview with watchlist, market summary and chart comparing NVIDIA with QQQ.](docs/readme/overview-preview.jpg)](https://bigtech-alpha.vercel.app/)

<sub>Live workspace screenshot captured on 31 December 2026 with provider-reported adjusted closes dated 30 December 2026. This image is a dated snapshot, not a live quote feed.</sub>

## Explore the workspace

| Workflow | What you can investigate |
|:--|:--|
| [**01 · Overview**](https://bigtech-alpha.vercel.app/?view=overview) | Market headline, eight-company ticker, market breadth, absolute movers and a benchmark chart. |
| [**02 · Market Watch**](https://bigtech-alpha.vercel.app/?view=markets) | Sort and filter daily adjusted closes, inspect recent history and compare session movement. |
| [**03 · Company Research**](https://bigtech-alpha.vercel.app/?view=research&symbol=NVDA) | Explore dated price history, quote snapshots, fundamentals and company context. |
| [**04 · Financials**](https://bigtech-alpha.vercel.app/?view=financials&symbol=MSFT) | Annual and quarterly reported statements and separately requested SEC EDGAR XBRL facts with filing links. |
| [**05 · Compare & Risk**](https://bigtech-alpha.vercel.app/?view=compare&symbol=AAPL) | Align common dates; compare cumulative returns, volatility, drawdown and correlation. |
| [**06 · Strategy Lab**](https://bigtech-alpha.vercel.app/?view=strategy&symbol=NVDA) | Examine a historical moving-average long/cash rule against buy-and-hold with explicit friction and no future data. |
| [**07 · News & Earnings**](https://bigtech-alpha.vercel.app/?view=news&symbol=NVDA) | Provider-reported earnings dates and publisher-linked news; no generated headlines. |
| [**08 · Data Status**](https://bigtech-alpha.vercel.app/?view=sources) | Check symbol coverage, valid session counts, observation dates and original sources. |

> **Try a five-minute research session:** identify a mover in Overview → open its Company Research page → compare against QQQ → review reported financials → verify the data's observation date on Data Status.

### Designed around the data

- Calm navy-and-mint editorial design, serif headlines and tabular numbers; signs accompany market movement colors.
- Interactive comparison charts with crosshairs, exact-value tooltips, keyboard inspection and range controls.
- Responsive desktop and mobile layouts, light and dark themes, accessible focus states and <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> workspace search.
- Skeleton loading, explicit unavailable states, retry controls and CSV export where supported.

## How it works

The frontend and analytics service are deployed independently. The browser never receives the server-to-server API credential.

```mermaid
flowchart LR
    U["Researcher"] --> W["Next.js / React<br/>Vercel"]
    W --> P["Same-origin<br/>allowlisted API proxy"]
    P --> A["FastAPI / Uvicorn<br/>Railway"]
    A --> C["Bounded cache and<br/>provider adapters"]
    C --> Y["Yahoo Finance<br/>yfinance"]
    C --> S["SEC EDGAR<br/>on-demand XBRL"]
    A --> R["Validated analytics<br/>pandas / NumPy"]
    R --> P
    P --> W
    W --> X["Charts · tables · CSV"]
    classDef UI fill:#173044,stroke:#96e7ce,color:#f1f7fb
    classDef DATA fill:#e4f0ec,stroke:#477b6b,color:#173044
    class W,P,A,R UI
    class Y,S,C DATA
```

| Layer | Technology and design |
|:--|:--|
| Interface | Next.js App Router, React, TypeScript, Lucide, responsive SVG/chart components |
| Analytics | Python, FastAPI, Uvicorn, pandas, NumPy |
| Data | Yahoo Finance through yfinance; SEC EDGAR Company Facts API on demand |
| Reliability | Fixed symbol/endpoint allowlists, validation, bounded concurrency, rate limiting, short-lived caches and explicit error responses |
| Deployment | Vercel frontend + Railway backend; original Streamlit implementation retained separately |
| Verification | pytest, Playwright desktop/mobile, axe accessibility checks, GitHub Actions |

### What the app measures — and what it does not

| Data contract | Treatment |
|:--|:--|
| Daily prices | Adjusted provider closes; unfinished regular US sessions excluded. |
| Quote snapshots | Optional provider trade timestamp kept separate from retrieval time. Prices may be delayed. |
| Comparisons | Overlapping observed dates only; never forward-filled. QQQ and SPY are ETF proxies, not index values. |
| Financials | Reported fiscal periods; SEC annual USD facts retain accession, filing date, actual periods and source links. SEC facts are not mixed into Yahoo statements. |
| Earnings and news | On-demand provider metadata, dates and original publisher links; availability varies. |
| Strategies | Descriptive long/cash moving-average rules; next-observed-close execution, warm-up, friction and benchmark buy-and-hold. Taxes and interest excluded. Not forecasts or orders. |
| Missing data | The 2.0 workspace is provider-only. No fabricated prices, bundled reference CSV fallback or substituted missing observations. |

Yahoo Finance access through yfinance is unofficial research access, not a licensed streaming exchange feed. Review provider data rights and obtain licensed data for commercial redistribution. SEC requests follow [fair-access guidance](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data); set a monitored contact in `SEC_USER_AGENT`. Provider responses may be partial or unavailable even when the application is healthy.

## Run locally

**Requirements:** Python 3.12, Node.js 22 or newer, npm and Git.

```bash
git clone -b fullstack-v2 https://github.com/jyotheeswar012-max/bigtech-alpha.git
cd bigtech-alpha

# Terminal 1 — Python analytics API
python -m venv .venv
source .venv/bin/activate
python -m pip install -r api/requirements.txt
python -m uvicorn api.service:app --host 127.0.0.1 --port 8080
```

In a second terminal:

```bash
cd bigtech-alpha/frontend
npm ci
cp .env.example .env.local
npm run dev
```

Open **http://localhost:3000**. Interactive API documentation is available at **http://localhost:8080/docs**.

| Environment variable | Where it belongs |
|:--|:--|
| `ALPHA_API_URL` | Frontend server; local default from `.env.example`, Railway HTTPS URL in production |
| `ALPHA_API_TOKEN` | Optional matching **server-only** credential on both services |
| `SEC_USER_AGENT` | API service; application name and monitored contact email |

Never prefix secret values with `NEXT_PUBLIC_` or commit them to source control. See [DEPLOYMENT.md](DEPLOYMENT.md) for service configuration and hosting limits.

<details>
<summary><strong>API reference</strong> · endpoint map</summary>

| Method | FastAPI route |
|:--|:--|
| GET | `/health` |
| GET | `/v1/market` |
| GET | `/v1/company/{ticker}/quote` |
| GET | `/v1/company/{ticker}/history?period=1Y` |
| GET | `/v1/company/{ticker}/financials?kind=annual` |
| GET | `/v1/company/{ticker}/events` |
| GET | `/v1/company/{ticker}/strategy` |
| GET | `/v1/compare?a=AAPL&b=QQQ&period=1Y` |

The frontend proxies the approved data routes through `/api/alpha/`. API responses distinguish available, partial and unavailable results and preserve observation and retrieval timestamps. The health endpoint is public; the optional service token protects `/v1/` routes.
</details>

## Test and verify

Run backend checks from the repository root with the virtual environment active:

```bash
python -m pip install pytest==9.2.0 httpx
python -m pytest api/test_service.py -q
```

For repeatable browser checks, run the **fixture-only API** instead of the live API in a separate terminal:

```bash
python -m uvicorn api.fixture_server:app --host 127.0.0.1 --port 8080
```

Then in `frontend/`:

```bash
npm ci
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser suite exercises keyboard interactions, loading, failure states, mobile and desktop navigation, both themes and automated accessibility rules. These checks are not a blanket WCAG certification. Live smoke checks are separate from deterministic tests, so upstream failures are not silently substituted.

<details>
<summary><strong>Legacy Streamlit workspace</strong> · retained for reference</summary>

The original implementation includes market quotes, candlesticks and volume, company research, stock performance, provider financials, interactive financial landscape, descriptive analytics and data observatory.

```bash
python -m pip install -r requirements.txt
streamlit run nexus.py
```

Legacy Provider-only mode is the default. Its separate Automatic and Reference modes may use explicitly labelled, unvalidated bundled reference data. The production Next.js / FastAPI workspace is strictly provider-only. The legacy 3D projection has rotation/tilt controls, independent axis scales, exact-value hover and an underlying table; it does not blend current valuation with historic fiscal periods without labels.

Legacy test commands: `python -m pytest`, `python tests/smoke_app.py`, `python tests/smoke_provider.py`, and `python tests/browser_smoke.py` after installing Python Playwright and Chromium.
</details>

## Project documentation

- [Architecture and data boundaries](ARCHITECTURE.md)
- [Deployment and local setup](DEPLOYMENT.md)
- [Security review](SECURITY.md)
- [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)

---

<p align="center"><strong>Built by Jyotheeswar Reddy</strong><br />
  <a href="https://bigtech-alpha.vercel.app/">Live project</a> · <a href="https://github.com/jyotheeswar012-max">GitHub profile</a><br />
  <sub>Academic research and education. Not a brokerage, recommendation service or trading system.</sub>
</p>

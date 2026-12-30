# BigTech Alpha

A research workspace for Apple, Microsoft, Alphabet, Amazon, Meta, NVIDIA, Tesla and Netflix.

**[Open BigTech Alpha](https://bigtech-alpha.streamlit.app)**

## Workspace

- **Overview:** validated quote snapshots, movement breadth, dated sparklines and the performance lab with a QQQ/SPY benchmark.
- **Market quotes:** provider trade timestamps when available, quote refresh, candlesticks and volume.
- **Company research:** individual quotes and TTM fundamentals, benchmark comparison, annual/quarterly statements, official SEC filings and Yahoo Finance symbol links.
- **Stock performance:** moving averages, Bollinger bands, risk and return statistics.
- **Revenue & earnings:** reported annual and quarterly financial statements.
- **Company comparison:** interactive 2D or 3D financial landscape, revenue and profitability.
- **Risk & analytics:** common-date correlation, descriptive current valuation relationship and consecutive-year revenue growth.
- **Data insights:** transparent descriptive statistics, not a generative AI system.
- **Data observatory:** coverage and observation dates per company and source.

## Data and accuracy

The default **Provider only** mode requests Yahoo Finance through yfinance. If data is unavailable, it stays unavailable rather than substituting a reference dataset. Automatic mode can use the existing bundled reference dataset only when an entire provider dataset is unavailable, explicitly labelled. Reference mode is offline. The bundled CSV figures have not been independently validated.

Quotes use the regular-market price if returned, validate currency and numeric values, preserve missing fields, and display actual provider trade time if present. The retrieval timestamp is separate. Quotes and current fundamentals share a 60-second cache; daily histories and the combined dataset use up to 10 minutes; statements are cached separately. Requests use bounded concurrency. Quotes may be delayed and yfinance is an unofficial research tool, not a licensed real-time exchange feed. Review data rights and use licensed feeds for commercial redistribution.

Price comparisons require overlapping observed dates, never forward-fill missing prices, and use adjusted provider history. QQQ and SPY are ETF proxies rather than index values. Annual reports retain actual fiscal end dates; no TTM figure is re-labelled as an annual filing and no current market capitalisation or headcount is applied to past years. The 3D view combines fiscal-year revenue and margin with separately labelled latest valuation. Both views work without WebGL: the 3D projection has rotation and tilt controls, independent axis scales, exact-value hover labels and an underlying data table.

Primary-source SEC links open original company filings. Financial charts themselves use Yahoo Finance, or explicitly selected bundled reference data, not SEC-extracted data. No API keys or paid providers are required for this demo.

The two banner images are generated illustrations, not photos of identified exchanges. BigTech Alpha is for research and education, not a brokerage or a recommendation service.

## Run

```bash
python -m pip install -r requirements.txt
streamlit run nexus.py
```

## Tests

```bash
python -m pip install pytest
python -m pytest
python tests/smoke_app.py
python tests/smoke_provider.py
```

MIT License · Jyotheeswar Reddy.

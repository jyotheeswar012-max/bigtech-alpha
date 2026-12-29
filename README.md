# BigTech Alpha

A Streamlit market-research dashboard for Apple, Microsoft, Alphabet, Amazon, Meta, NVIDIA, Tesla and Netflix.

**[Open the deployed app](https://bigtech-alpha.streamlit.app)**

## Explore
- **Overview:** dated daily observations, 20-observation sparklines, side-by-side indexed performance and downloadable comparison.
- **Stock performance:** moving averages, Bollinger bands, volatility and historical returns.
- **Revenue & earnings:** annual and quarterly financial statements, income and margins.
- **Company comparison:** financial metrics and shares among selected companies (not total market share).
- **Risk & analytics:** correlations, regression and growth metrics.
- **Data insights:** transparent rule-based descriptive statistics, not generative AI.
- **Market quotes:** latest available Yahoo Finance quotes, candlestick and volume explorer, optional 60-second refresh, CSV export.

## Data provenance

Automatic mode requests data through yfinance and displays the source of each dataset. If a provider dataset is unavailable, the app may show the existing bundled, **unverified reference dataset** under its explicit label. Provider and reference observations are not blended within a dataset. Provider-only mode never substitutes bundled data. Bundled reference mode works offline.

Market quotes can be delayed. The latest available trade quote is not a guaranteed real-time exchange feed. Retrieval time is shown separately from the dates of historical bars. A failed quote is unavailable, not zero. The annual charts omit the provider's artificial TTM-as-calendar-year rows and do not repeat today's market capitalisation or employee headcounts across historical periods; those metrics are unavailable where genuine historical observations are missing. Fiscal-year reporting periods can differ across companies.

Generated city-banner image is illustrative, not a photograph of a specific exchange. This is a research and education project, not a brokerage or investment recommendation service.

## Run locally

```bash
python -m pip install -r requirements.txt
streamlit run nexus.py
```

For local tests:

```bash
python -m pip install pytest
python -m pytest
python tests/smoke_app.py
```

## Architecture

- `nexus.py`: app shell, navigation, cached source selection
- `live_data.py`: Yahoo Finance retrieval and legacy merge helpers
- `design.py`, `assets/`: presentation, sparklines, comparison and generated visual
- `pg_*.py`, `nexus_ld_page.py`: seven dashboard sections
- `*.csv`: bundled unverified reference datasets
- `tests/`: regression and app smoke tests

MIT License. Created by Jyotheeswar Reddy.

# BigTech Alpha 2.0: two-service deployment

The current Streamlit Community Cloud deployment is preserved. This new workspace has a Next.js frontend and an independent FastAPI service. No migration or switch has occurred until both services are accessible and tested.

## 1. Railway: analytics API

- Connect the existing `jyotheeswar012-max/bigtech-alpha` GitHub repository; use the **repository root** and the `fullstack-v2` branch. Create one service named `alpha-api` in a new free workspace/project (no paid compute or add-ons). Railway auto-detects the root Dockerfile.
- The container uses Python 3.12, one Uvicorn worker, the supplied `PORT` or 8080, and a non-root user. It does not install Streamlit/Plotly/Pillow or copy test fixtures and bundled CSVs.
- Configure the health check path `/health`, timeout 60 seconds, and one replica. For an IaC deployment use `.railway/railway.ts`; the deprecated railway.toml configuration is deliberately not used.
- Generate the service's public Railway HTTPS domain. Check `https://<railway-domain>/health` and `/v1/market` (or use the matching token header). Confirm 200/partial/unavailable states and actual observation dates.
- **Recommended:** create a random server-only `ALPHA_API_TOKEN` in the Railway variable settings. Set the same value in Vercel. Do not commit it, place it in a NEXT_PUBLIC variable, or paste it into chat. The health endpoint stays public. Set `SEC_USER_AGENT` to the app name and a monitored contact email per SEC fair access.
- Keep the free plan in serverless/sleep mode; do not add recurring keep-alive jobs or paid features. Railway's free plan is usage-limited and its services can sleep. Measure actual memory and credit use before any cutover. If free credits run out, wait for renewal; no paid upgrade without owner approval.

## 2. Vercel: web workspace

- Create a separate project from the **same** GitHub repository. Production branch: `fullstack-v2`; Framework: Next.js, root directory: `frontend`, Node 22 or newer. Use Hobby for a personal, noncommercial portfolio deployment.
- The install and build commands are `npm ci` and `npm run build`; the pinned lockfile and `frontend/vercel.json` are included.
- Before deployment set server-only `ALPHA_API_URL` to the **actual** Railway HTTPS base URL. If using the optional token, configure `ALPHA_API_TOKEN` with the matching value. Do not use `NEXT_PUBLIC_`.
- The frontend has its own server-side GET proxy for the fixed allowlisted endpoints. It handles timeouts, 429/503, missing configuration and unavailable provider datasets; it does not invent data.
- Test the assigned public Vercel URL on desktop and mobile, verify market daily prices, individual quotes, comparison, SEC on-demand status, financials, news, strategy, CSV export and navigation. Data sources can be unavailable even if both services are healthy.
- Keep the existing Streamlit URL available as a backup, then update the public portfolio link only after successful verification.

## Local development

From repository root in terminal 1:

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r api/requirements.txt
python -m uvicorn api.service:app --host 127.0.0.1 --port 8080
```

In terminal 2:

```sh
cd frontend
npm ci
cp .env.example .env.local
npm run dev
```

Open localhost:3000. The API docs are at localhost:8080/docs. For tests, use `python -m pytest api/test_service.py`, `npm run build`, and the full-stack GitHub workflow. Fixture tests are intentionally isolated from the production Docker image; provider network success is not a prerequisite for deterministic CI.

Links: [Railway Dockerfile](https://docs.railway.com/builds/dockerfiles), [Railway Free plan](https://docs.railway.com/pricing/free-plan), [Railway IaC](https://docs.railway.com/infrastructure-as-code/reference), [Vercel monorepos](https://vercel.com/docs/monorepos).

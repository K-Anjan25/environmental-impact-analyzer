<div align="center">
  <img src="apps/web/public/brand/mark.svg" alt="EcoImpact Lab logo" width="88" />
  <h1>EcoImpact Lab</h1>
  <p>A browser-based calculator for selected apparel and footwear processes. It shows the 16 EF 3.1 impact indicators for published process factors and totals only the rows you choose. It is not a complete product footprint.</p>
</div>

## Run locally

Start the API in one terminal:

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r services/api/requirements-dev.txt
cd services/api
../../.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Start the website in another terminal:

```bash
npm ci --prefix apps/web
npm run dev --prefix apps/web -- --host 0.0.0.0
```

## Optional saved-estimate backend (foundation)

The public catalog and calculator remain usable without sign-in or a database. Authenticated result history is an optional service and stays unavailable until both settings are configured:

- `GOOGLE_CLIENT_ID`: Google OAuth **Web** client ID; the API verifies ID-token signature, issuer, expiry, audience, and verified-email claim.
- `DATABASE_URL`: managed PostgreSQL connection URL. Require TLS using the database host's supported URL options, keep the URL in a secrets manager, and never commit it.

Apply schema migrations from `services/api` before deploying the API:

```bash
cd services/api
DATABASE_URL="$DATABASE_URL" .venv/bin/alembic upgrade head
```

The saved-estimate API stores the calculated result and catalog/methodology provenance only; it rejects raw product/material input fields. Anonymous calculation remains stateless. Saved-result creation requires an `Idempotency-Key` so retries do not create duplicate records. Owners can create teams, invite verified Google-email addresses with single-use seven-day tokens, and delete their saved results. Team members can view/export team-shared results; only owners can create shared results or delete them.

The frontend accepts Google ID-token sign-in when `VITE_GOOGLE_CLIENT_ID` is configured; it keeps the token in memory only. Signed-in calculations are autosaved as private result/provenance records, and `#/dashboard` loads authenticated records from the API. Guests can still calculate; their results are not autosaved. Team creation, invitation sending/acceptance UI, and switching an estimate to team visibility are not connected yet, although the protected API endpoints are in place. The API returns an invitation claim token once; production UI must deliver it over a trusted channel and must not log it. Do not describe shared teams as available until those UI flows and a real Google OAuth client plus TLS-enabled PostgreSQL have been configured and tested.

# Moini visitor statistics — Cloudflare Worker + D1

The website is still hosted on GitHub Pages. This separate Worker collects the main-page visit events and queries the D1 database. The Stats button opens the live aggregate dashboard in the HTML. No Cloudflare secret or database key is embedded in the site.

## One-time deployment (Mac / Windows / Linux)

Prerequisites: a Cloudflare account and Node.js/npm installed. Cloudflare's introductory D1 guide is at https://developers.cloudflare.com/d1/get-started/ .

1. Unzip this package. Open Terminal in the `moini-visitor-stats` folder (the folder containing `wrangler.toml`).
2. Install/use Cloudflare Wrangler and log in:
   ```sh
   npx wrangler login
   ```
3. Create a new D1 database:
   ```sh
   npx wrangler d1 create moini-visitor-stats
   ```
   Copy the database ID it prints. In `wrangler.toml`, replace `REPLACE_WITH_D1_DATABASE_ID` with that actual ID. Keep the binding name `DB`. The default allowed origin is `https://moinigulshan-hub.github.io` (the GitHub Pages host seen in your screenshots). If you use a custom domain, add its HTTPS origin to the comma-separated `ALLOWED_ORIGINS` variable. Do not include a page path.
4. Initialize the production database and deploy the Worker:
   ```sh
   npx wrangler d1 execute moini-visitor-stats --remote --file=./schema.sql
   npx wrangler deploy
   ```
   When Wrangler prompts for a workers.dev subdomain, set one in your Cloudflare account if needed.
5. Copy the HTTPS Worker URL shown after deployment, e.g. `https://moini-visitor-stats.YOUR-SUBDOMAIN.workers.dev`. Open the updated `Moini_Robotic_Mask(12)(2).html` in a text editor. Search for the exact line:
   ```js
   const VISITOR_STATS_API = "";
   ```
   Paste your actual Worker URL inside the quotes (no trailing slash). Example only:
   ```js
   const VISITOR_STATS_API = "https://moini-visitor-stats.YOUR-SUBDOMAIN.workers.dev";
   ```
6. Save the HTML and replace the currently hosted file on GitHub Pages (rename to `index.html` if that is the GitHub Pages entry file). Refresh the hosted page, click **Stats**, and confirm at least one visit is recorded. Try a different browser/device for another unique-browser count. With privacy preferences active, a visit may intentionally not be recorded.
7. To verify the Worker separately, open `https://YOUR-WORKER.workers.dev/api/stats?range=all` in a browser. It should return JSON aggregates. If it returns a 503 error, check that the `DB` binding and D1 schema exist. A recently initialized database legitimately returns zero visits.

## What gets counted

- A homepage load or a return via browser back/forward cache counts as a page visit when the tracking request succeeds. Opening Stats or refreshing the dashboard does not create a separate visit.
- Repeat visits in the same browser are grouped by a randomly generated anonymous ID; D1 stores its SHA-256 hash, never the raw IP, personal name, user-agent or exact location.
- Cloudflare supplies approximate country codes from its request metadata. Unknown countries are identified as Unknown. Country results are **not** exact GPS location.
- Unique browsers are estimates, not unique humans. A different browser/device or cleared storage creates another ID; a browser visiting from different countries can appear in multiple country rows. Country-level unique totals may therefore exceed the overall unique count.
- The site respects Do Not Track / Global Privacy Control and blocked requests. Historical visits before deployment are not available. This is lightweight analytics; it does not guarantee bot detection or perfect counts.
- The Stats button and aggregate API are public. No individual visit identities or IPs are shown. If you need owner-only access, add authentication before exposing the stats endpoint.
- Review your applicable privacy notice/consent requirements before tracking real visitors and monitor usage/quotas in your Cloudflare account. Data remain in your D1 database until deleted. For a retention period or more advanced bot protection, extend the Worker/database accordingly.

## Files

- `src/index.js` — Worker endpoints: POST /api/visit, GET /api/stats?range=all|7|30
- `schema.sql` — required D1 table and indexes (safe to apply more than once)
- `wrangler.toml` — replace only the placeholder D1 database ID and adjust origin if needed
- `package.json` — JavaScript module configuration

The HTTP behavior and SQL queries were tested locally using a SQLite-backed D1 simulation. A successful real deployment and actual hosted-site verification require your Cloudflare account.

# TokenWise | LLM Cost Optimizer

TokenWise helps engineering leads and founders estimate monthly LLM API spend and compare model changes, caching, batching, routing, and committed capacity. It turns workload data into a deterministic cost report that users can share or receive by email.

## Demo and screenshots

- **Deployed app:** [TokenWise on Vercel](https://tokenwise-cost-optimizer.vercel.app/)
- **Demo video:** [Watch the 40-second calculator walkthrough](https://tokenwise-cost-optimizer.vercel.app/tokenwise-demo.mp4). It shows the landing page, sample workload, results dashboard, and embedded calculator.

| Landing page | Workload editor | Results dashboard |
| --- | --- | --- |
| ![TokenWise landing page](docs/screenshots/landing.png) | ![Workload editor with manual entry controls](docs/screenshots/workload.png) | ![Results from a sample workload calculated locally](docs/screenshots/results.png) |

The [embedded calculator screenshot](docs/screenshots/widget.png) shows the optional widget.

## Quick start

Use Node.js 22 LTS and npm. From the repository root on Windows:

```powershell
npm ci --prefix backend
npm ci --prefix frontend
if (!(Test-Path backend/.env)) {
  Copy-Item backend/.env.example backend/.env
}
```

Start `npm run dev --prefix backend` and `npm run dev --prefix frontend` in separate terminals. Open [TokenWise locally](http://localhost:5174). The manual estimator works without provider keys or MongoDB. MongoDB is needed for persisted reports, leads, and shared abuse counters. Keep the environment file local.

In VS Code, you can run both services through **Tasks → Run Task → TokenWise: Start** after installing dependencies. The backend defaults to port 5002 unless `PORT` is set in `backend/.env`. Verify the frontend proxy at [local API health](http://localhost:5174/api/health). For the manual calculator, an `ok` status with `database: "not connected"` is expected if MongoDB is left unconfigured.

Run `npm test --prefix backend` for the automated tests. Both apps also support `npm run lint`, `npm run typecheck`, and `npm run build` with the appropriate `--prefix backend` or `--prefix frontend`.

### Environment variables

Set these in the backend environment. See [the example file](backend/.env.example) for the complete list and defaults.

| Settings | Use |
| --- | --- |
| `PORT`, `PUBLIC_APP_URL` | API port and the public HTTPS origin used in report URLs. |
| `MONGODB_URI`, `RATE_LIMIT_SECRET` | Persistent app database and stable server secret for keyed IP hashes. |
| `AI_INTAKE_ENABLED`, `GEMINI_API_KEY` | Enable Gemini extraction when MongoDB quotas are available. |
| `EMAIL_ENABLED`, `RESEND_API_KEY`, `EMAIL_FROM` | Enable report email with a sender on a verified Resend domain. |
| `METERLINE_BOOKING_URL` | Optional HTTPS destination for high-savings results. |
| `PRICE_ALERTS_ENABLED` | Enable the background price-revision worker. Requires configured email and MongoDB. |
| `SPOT_CHECK_ENABLED`, provider API keys | Optional live comparison. Configure only the providers to be used. |

### Deploy

#### Vercel

Create two Vercel projects with root directories `backend` and `frontend`. The backend uses the Express preset and exports its serverless entry from `backend/app.mjs`. The frontend uses Vite and forwards API, report, and unsubscribe requests to the HTTPS origin in its `TOKENWISE_API_ORIGIN` project variable.

Set the backend's MongoDB and provider variables in Vercel's project environment. Set `PUBLIC_APP_URL` to the frontend production origin so report links use the public website. Deploy again after changing project settings. Verify `/api/health` and `/api/models` through the frontend origin, then create a report and exercise the email flow.

For a CLI deployment, run `npx vercel deploy --prod` from `backend` first. From `frontend`, set `$env:TOKENWISE_API_ORIGIN = 'https://your-backend.vercel.app'` in PowerShell before running `npx vercel deploy --prod`. This supplies the backend origin when the CLI evaluates `frontend/vercel.ts` locally.

The local price-alert timer requires a long-lived server process. Vercel's request-driven entry does not start that timer. Scheduled price-change emails require a separate scheduled job.

#### Reverse proxy on a VM or container

Build each app with `npm run build --prefix frontend` and `npm run build --prefix backend` after installing from the lockfiles. Serve `frontend/dist` as static files and run `npm run start --prefix backend` on the same VM or container network namespace as the reverse proxy. Express currently listens on loopback. Forward `/api/*`, `/reports/*`, and `/price-alerts/*` to Express before applying the frontend HTML fallback. Serve the static logo and widget script from the frontend. Configure TLS, point `PUBLIC_APP_URL` at that HTTPS origin, and set trusted proxy boundaries before relying on per-client-IP throttles. Verify report links and email with a test submission on the deployed URL.

## Decisions

1. **Deterministic costs.** Published rates and explicit discount order make calculations reproducible. Keeping the catalog current requires manual source checks.
2. **AI assistance with review.** Gemini reduces data-entry work, and the editable form keeps users in control when fields are ambiguous. Review adds a step before estimation.
3. **Static client with server-rendered share pages.** Vite keeps the editor simple to ship, while Express gives crawlers complete metadata. This requires coordination between frontend assets and API routes.
4. **Separate private leads and public snapshots.** Sharing works without an email, and contact data stays in a private collection. Creating and emailing a report involves separate persistence and delivery steps.
5. **Shared MongoDB quota reservations.** Atomic reservations bound aggregate intake and spot-check cost across server instances. Keeping failed reservations can use the daily allowance before the provider has billed that much. MongoDB was requested for this build and needs acceptance against the assignment's listed storage options.

## Workload input

Open the form, choose a provider and model on each line, and enter the request, token, task, quality, cache-prefix, and batch details. Add up to 20 lines and select **Calculate costs**. Drafts save to this browser as you edit.

`GET /api/models` serves the catalog and its verification date. Each model links to its provider's documentation. Catalog labels describe the selected lineup and will be revisited when preparing submission-week pricing and task-specific quality evidence.

DeepSeek's two native API models cover flagship and mid-tier. The smallest entry is DeepSeek's R1 Distill Qwen 1.5B, available on demand through Fireworks AI. Groq supplies the hosted open-weight lineup, including its Qwen preview.

`POST /api/workloads/validate` accepts `{"workloads": [...]}` and returns the validated rows or row-specific errors. The validation endpoint requires no database or provider key.

## Cost engine

`POST /api/estimate` takes the same payload. It returns per-line and total costs, an ordered savings breakdown, standalone model-switch and routing comparisons, and up to three model options for the requested task tier. The engine compares distinct traffic allocations before pricing cache and batch on the selected models. Fee assumptions, rates, and task-tier evidence are in [PRICING_SOURCES.md](PRICING_SOURCES.md) and [MODEL_TIERS.md](MODEL_TIERS.md).

The Fireworks DeepSeek distill uses dedicated hosting without a public per-token price. That line is clearly marked as unpriced, and the totals cover only workloads the catalog can price. Estimation does not require a database or AI API key.

## Results page

The results view displays the monthly baseline and optimised spend, annual savings, the aggregate savings chart, and up to three qualifying options per workload. An estimate above $1,000 per month shows a Meterline call option. An estimate below $50 per month or an already efficient stack shows a price-drop signup. Partial estimates identify missing lines and defer the follow-up until the full stack is priced.

## Lead capture and report email

From a priced estimate, a visitor can save the report with an email address and optional company, role, and monthly LLM spend band. The same form supports call requests and price-drop signups. An HTTPS `METERLINE_BOOKING_URL` enables direct booking.

The lead and a version of the estimate without contact information are saved together in MongoDB, using `MONGODB_URI`. MongoDB is an explicit stack choice requested for this project and differs from the assignment's listed lead storage options. Existing signups from the earlier PostgreSQL results flow remain in their original storage and are not migrated. New forms use `POST /api/leads` exclusively.

Set `EMAIL_ENABLED=true`, `RESEND_API_KEY`, and `EMAIL_FROM` to a sender authorised by Resend. Use the same `PUBLIC_APP_URL` as the sharing setup below. The API saves before attempting email and returns the report link even if email is unavailable. An attempt is reported as accepted only after Resend acknowledges it. Failed or ambiguous attempts can be retried from the saved form within the provider's idempotency window. The link is viewable by anyone who has it, and private contact fields never appear in the report response. [Resend Send Email API](https://resend.com/docs/api-reference/emails/send-email) · [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys)

The lead form allows five submissions per IP per 15-minute window and rejects oversized or invalid fields. Email is limited to 254 characters and company and role are limited to 100 characters each. A server-side `RATE_LIMIT_SECRET` can key the IP hash and should match across deployed API instances. Both lead and AI limits share MongoDB-backed atomic counters. Direct requests use the socket IP. Behind a proxy, configure a trusted client-IP boundary before relying on per-visitor limits. When a lead limit is hit the API returns HTTP 429 with a retry time. When AI's $5 UTC-day reservation cap is reached there are no further generation calls for that day, and manual estimates continue to work.

## Shareable reports

On the results screen, select **Create share link**. TokenWise saves a snapshot with a unique address even if the visitor leaves the email field blank. It shows models, request volumes, estimated costs and savings, plus a call to estimate another workload. The sharing endpoint accepts only the workload fields and allows twenty link creations per IP per 15 minutes. Contact records are private and kept separately. If the visitor emails a report from the same results screen, the email uses the same link.

Set `PUBLIC_APP_URL` to the deployed HTTPS frontend origin. Route both `/api/*` and `/reports/*` to Express before any frontend fallback. Express serves the initial HTML with canonical, Open Graph, and Twitter/X metadata, and generates a report-specific 1200×630 PNG at `/reports/:id/og.png`. Vite proxies both paths in local development. Use the deployed URL when sharing externally, since crawlers and recipients cannot reach localhost.

## Plain-English intake

Select **Extract details**, then **Add to workload form**. Review the inferred fields and fill in blanks before validating. Extracted rows replace the initial untouched starter row or append to an existing draft. The description goes to Gemini on extraction. The description and unapplied results are stored in this tab for reloads, and applied workloads are saved in browser local storage. The quota database stores counters only. Use the same local URL for a draft, since localhost and 127.0.0.1 have separate browser storage.

To enable intake, set `AI_INTAKE_ENABLED=true`, `GEMINI_API_KEY`, and `MONGODB_URI` in `backend/.env`, then restart the API. Use a dedicated Gemini project and share one quota database across instances using that project. The MongoDB user needs access to create the quota collection and TTL index and update its counters. Direct local access uses the socket IP. Behind a reverse proxy the default groups requests by the proxy IP until the deployment configures a trusted IP boundary.

The API accepts up to 3,000 characters, allows four attempts per IP per minute, and atomically reserves against a $5 UTC-day budget before generating an answer. Gemini Count Tokens measures the full request. The reservation includes input overhead and the configured output limit, including thinking. Reservations are kept for failed or timed-out calls because usage may still be billed. The manual form remains available when AI is off, the quota store is unavailable, or a limit is reached. [Gemini model limits](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite) · [Gemini pricing](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite)

## Bonus features

- **Live spot-check.** Set `SPOT_CHECK_ENABLED=true` and configure server API keys for both models in a comparison. Keys use the names in `backend/.env.example`. The API picks the replacement or routing model from the deterministic estimate, sends the same prompt to both providers without tools, and keeps the prompt and answers out of TokenWise storage. It allows 1,200 UTF-8 bytes, up to 512 generated tokens per provider request, one comparison per IP every 15 minutes, and a conservative 50¢ reservation for the pair against the same $5 UTC-day ledger as intake. It makes no provider request if throttled or if a key is missing.
- **Usage CSV.** Export OpenAI or Anthropic usage grouped by model, then upload a CSV of up to 1 MB. Use model, input tokens, output tokens, and request count columns. For a single-model export without request counts, enter the count separately. The importer computes weighted token averages and scales request volume to a 30-day month using the days you enter. It skips models outside the catalog, leaves existing rows in place, and keeps the original CSV out of storage. Review the imported task, quality, cache, and batch defaults before calculating. [OpenAI usage exports](https://help.openai.com/en/articles/10478918-reviewing-api-usage-and-costs) · [Anthropic usage exports](https://support.claude.com/en/articles/9534590-cost-and-usage-reporting-in-the-claude-console)
- **Price-change alerts.** Set `PRICE_ALERTS_ENABLED=true` with working email configuration and MongoDB. When verified rates in `backend/src/services/costCatalog.ts` change and the new build runs, the worker recalculates opted-in workloads. It sends an email only when the displayed monthly savings changes and includes an updated report and an unsubscribe link. The worker runs on startup and hourly. Historical signups without workload inputs need to opt in again from a new estimate. Route `/price-alerts/*` to the backend in deployment. The worker uses catalog revisions as its trigger, so upstream prices need to be verified and published to the catalog.
- **Embeddable calculator.** Add `<script async src="https://YOUR-DEPLOYED-HOST/widget.js"></script>` to a post. It creates a self-contained calculator without lead forms. Serve `/embed` through the frontend fallback, keep `/api/*` on the app origin, and allow framing for the embed route on your host.
- **Launch copy.** [Launch post draft](LAUNCH_POST.md) includes a placeholder for the deployed URL.

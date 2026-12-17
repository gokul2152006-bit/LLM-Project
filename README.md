# TokenWise — MERN starter
A proposed LLM cost estimator for engineers and founders. This is an initial scaffold, NOT a submission-ready application.

## Windows / VS Code
Install Node 22 LTS and Git. Extract ZIP, open this folder in VS Code. In terminal 1: `cd backend`, `npm install`, `Copy-Item .env.example .env`, `npm run dev`. In terminal 2: `cd frontend`, `npm install`, `npm run dev`. Open http://localhost:5174 and http://localhost:5002/api/health. No database or paid key needed for initial UI. To connect MongoDB Atlas, create your own cluster/database user, allow your IP, put connection string in backend/.env and restart. Never use company ERP credentials. Commit generated lockfiles and switch CI to npm ci.

## Decisions (initial, review yourself)
1. React/Vite for familiarity and fast local iteration.
2. Express for separate testable API boundaries.
3. MongoDB per requested MERN stack; PDF names other databases, so acceptance is uncertain. Safest alternative is Supabase PostgreSQL.
4. TypeScript and Zod for typed boundaries.
5. AI disabled until shared atomic budget and validation exist; deterministic math independent of AI.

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

## Before submission
Add three actual screenshots, demo video link, live URL, production setup and final decisions. See ROADMAP.md. No deployment or dependency installation verified here.

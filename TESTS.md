# Automated tests

Run `npm ci --prefix backend` and then `npm --prefix backend test` from the project root. To run one file, use `npm --prefix backend test -- src/services/costEngine.test.ts`, replacing the path with the file you need, relative to the backend. The suite contains 48 tests across eight files.

| File | Coverage |
| --- | --- |
| `backend/src/services/baseline.test.ts` | Monthly cost with synthetic prices, zero-token cost, and rejection of negative prices. |
| `backend/src/workloads.test.ts` | All 18 catalog selections against the validation API, provider/model mismatches with row indexes, numeric bounds and integer checks, and the one-to-twenty-row limit. |
| `backend/src/intake.test.ts` | Nullable fields, invalid outputs, structured Gemini request and response parsing, truncated output, quota-before-extraction ordering, input limits, disabled intake, unavailable quota storage, and manual fallback for provider failure, timeout, and empty output. Provider responses and quota decisions are mocked. |
| `backend/src/services/costEngine.test.ts` | Baselines, long-context rates, extreme volumes, task eligibility, model-specific caching, an explicit Groq batch/caching double-counting regression and published stacked batch pricing, commitment, routing, partial totals, and catalog coverage. |

The workload API tests also exercise the estimate endpoint.

| File | Coverage |
| --- | --- |
| `backend/src/results.test.ts` | Exact results thresholds, efficient and partial estimates, chart payload, booking URL checks, and input validation, storage, deduplication, and rate limiting through the results API with an isolated PostgreSQL instance. |
| `backend/src/leads.test.ts` | Lead limits, quota rejection, private contact fields, saved report reads, transaction email acceptance and rejection, and Resend payload/idempotency. Uses an isolated HTTP server with injected database and email doubles. |
| `backend/src/share.test.ts` | Unique share links, server-rendered metadata, displayed model volumes, generated PNG dimensions, bad IDs, rejection of contact fields, and creation quotas. Uses an isolated HTTP server and the real PNG renderer. |
| `backend/src/bonus.test.ts` | CSV aggregation, Anthropic cache-token fields, missing request totals, alert consent and coverage, prompt byte limits, model selection, and quota-before-provider ordering. |

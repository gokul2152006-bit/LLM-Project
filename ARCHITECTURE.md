# Architecture

```mermaid
flowchart LR
  B[React calculator and results] -->|estimate and validated workloads| E[Express API]
  B -->|optional text intake| E
  B --> L[Browser draft storage]
  E -->|atomic quota and private leads| M[(MongoDB)]
  E -->|count tokens and structured extraction| G[Gemini API]
  E --> C[Deterministic cost engine]
  C --> P[Versioned prices and task tiers]
  E -->|report snapshot| M
  E -->|report link| R[Resend]
  E --> H[Public HTML and PNG preview]
```

## Request flow

1. Enter rows manually, import usage, or send a plain-English description to Express. The server limits size and per-IP attempts, counts the Gemini request, and reserves the cost ceiling in MongoDB before generation.
2. Gemini produces structured JSON. Zod validates model/provider pairs and inferred fields. The browser shows the draft for review. Unknowns remain blank, and failed extraction keeps the manual path available.
3. The estimate endpoint validates confirmed rows. Published rate bands, task tiers, and deterministic math produce the baseline, compatible savings, and per-line recommendations. The engine prices each traffic segment under its selected model and controls which discounts stack.
4. A share request saves a public snapshot with no contact details. Optional lead capture stores contact details separately and attempts transactional email with the report link. Express renders the initial share HTML and social card from the stored snapshot.

## Stack choice

React makes workload editing, results, and the widget reusable. Vite keeps local iteration and static delivery simple. TypeScript and Zod check internal and external boundaries. Tailwind gives the app and server-rendered reports a consistent, responsive UI. Express separates the provider integrations from the browser. MongoDB provides persistent snapshots, private leads, and shared atomic quotas. It was chosen for the requested MERN stack. The assignment lists SQL and Firebase alternatives, so confirm MongoDB acceptance before submitting.

## Cost and latency

Intake limits descriptions to 3,000 characters and four attempts per IP per minute. Token counting has a four-second timeout and generation has a 12-second timeout. An atomic shared ledger reserves up to a $5 UTC daily ceiling, with conservative output ceilings and failed reservations retained. Intake fails closed when the quota store is unavailable. The optional spot-check uses the same daily ledger plus a tighter rate limit. Manual estimation needs no model call.

## At 10,000 reports per day

Ten thousand daily reports average about seven per minute. Measure peak traffic before sizing. Move transactional emails and alerts into an idempotent queue with retry and delivery tracking. Cache public HTML and PNGs by immutable report ID at the edge. Review MongoDB indexes and expiry policies for reports and quota records. Add per-provider latency, spend, error rate, and queue-age metrics, plus concurrency limits and dead-letter monitoring. Load-test report creation and image rendering independently.

# Initial architecture proposal
Browser React/Vite -> Express API -> deterministic engine / MongoDB / Gemini / email. Local Vite proxies /api. Production: Vercel frontend and Render backend proposed; configure same-origin proxy or explicit CORS and server-rendered public report HTML with dynamic OG/Twitter metadata. Current server binds loopback only; adapt host and platform PORT for deployment.

Planned flow: text -> validated extraction -> editable form -> verified catalog and quality filter -> baseline and compatible optimization scenarios -> persisted public report -> optional private lead and email.

MongoDB is not explicitly listed by the brief; document your interpretation or migrate persistence to Supabase. Keep repository interfaces separate. Use atomic shared daily budget reservations before every LLM call, conservative maximum token costs, no unbounded retries, fail closed on DB failure, timeout and manual fallback. At 10k reports/day consider indexes, caching catalog, bounded concurrency, queues for email, metrics and retention. These are design proposals, not implemented guarantees.

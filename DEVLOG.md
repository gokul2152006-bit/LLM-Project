# TokenWise development log

This log summarizes the major implementation and deployment changes. [BUILD_LOG.md](BUILD_LOG.md) records the dated work and its verification status.

## December 17, 2026

- The initial repository snapshot included workload entry, schema-validated AI intake, the deterministic cost engine, lead capture, public reports, and automated tests. See commit `52fe9f6`.
- The next update added the refreshed interface, usage CSV import, live model comparison, price-alert support, and the embeddable calculator. It also added submission documentation and screenshots. See commit `4d30e6a`.
- The frontend and backend were deployed as separate Vercel projects. The frontend proxies API and public report routes to Express. When the deployed runtime failed to load the native CSS dependency, compiling the public report stylesheet during the build restored the route. See commit `3b6d0ff`.
- The public site and manual calculator were verified, and the demo video was published. MongoDB connectivity was still unresolved at that stage. See commit `27176c7`.

## December 18, 2026

- Verified the production MongoDB connection, tested Gemini intake with a synthetic workload, and generated a public report that opened successfully. Intake recovered the model and monthly request count and left unspecified token counts blank for review.
- Added and published the TokenWise browser-tab icon. See commit `d115544`.
- Reran the local backend suite. All 48 tests passed, including coverage for discount double-counting, invalid AI output, and public report sharing.
- Configured production report email settings and redeployed the backend. Receipt of an email in a recipient inbox remained unverified in these checks.

## Links

- [Live TokenWise app](https://tokenwise-cost-optimizer.vercel.app/)
- [Calculator demo](https://tokenwise-cost-optimizer.vercel.app/tokenwise-demo.mp4)
- [Local setup and deployment](README.md)
- [Automated test inventory](TESTS.md)

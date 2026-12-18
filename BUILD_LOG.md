# Build log

cal## Day number unverified — 2026-12-17

**Hours worked:** Unverified.

**Shipped today:** Deployed the Vite frontend and Express backend to Vercel. Verified the production calculator with a sample workload, published the demo video, and added both links to the README.

**Learned:** The backend built successfully on Vercel but failed at runtime because its native CSS dependency was missing. Compiling the report stylesheet during the build restored the stylesheet endpoint in production.

**Stuck on:** The production API responded, but MongoDB was unreachable from Vercel. I could verify manual estimation while saved reports and report email remained blocked.

**Tomorrow:** Connect the production database and test AI intake, report creation, sharing, and email delivery separately.

Git evidence — `52fe9f6` initial project snapshot, `4d30e6a` UI and documentation updates, `3b6d0ff` Vercel setup, `27176c7` production links and demo video.

## Day number unverified — 2026-12-18

**Hours worked:** Unverified.

**Shipped today:** Verified that MongoDB was connected on Vercel. A sample AI intake request extracted 40,000 monthly requests and left unspecified token counts blank for review. Created a report with synthetic data and opened its public URL successfully. Published the TokenWise browser-tab icon and reran the 48 backend tests.

**Learned:** The project loads production credentials from Vercel. Verifying the health endpoint, AI intake, and report creation separately made it clear when the database and Gemini configuration were working.

**Stuck on:** I verified that the Resend variables were present and redeployed the backend. Delivery to a recipient inbox remained unverified.

**Tomorrow:** Verify that a report email reaches a test inbox and its link opens the saved report. Record customer feedback and complete the remaining dated entries from the assignment work record.

Git evidence — `d115544` favicon and submission document updates. Production API and test results support the verification listed above.

## Six-day record status

The repository shows five commits across these two dates. The assignment start date, actual hours, and remaining daily activity have not been verified. Once those records are available, place the dated entries above in their correct assignment-day positions and fill the remaining days using the PDF's format below. Record zero hours only for an actual day off and include the reason.

```markdown
## Day N — YYYY-MM-DD
**Hours worked:** X
**Shipped today:** ...
**Learned:** ...
**Stuck on:** ...
**Tomorrow:** ...
```

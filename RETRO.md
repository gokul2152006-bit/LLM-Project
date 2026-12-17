# Retrospective

These draft answers are based on the project record. Confirm they reflect your own experience before submitting, especially which bug felt hardest and the self-ratings.

## 1. Hardest bug

The intake quota behavior was the hardest issue visible in the project record. The form alternated between an IP rate-limit message and a daily budget message during manual testing. They look like the same failure from the browser, but they represent different checks. If the daily reservation overestimates a normal request, the app can reject a small extraction despite having enough budget for the actual call. Meanwhile, simply removing the reservation would violate the assignment's cost cap.

The useful debugging step was to inspect the reservation calculation separately from the extraction response. The implementation uses Gemini's token count for the full request and includes a conservative output ceiling and overhead. A regression test starts with 492 cents already reserved and proves a normal request still fits. Other tests check that a rejected quota or unavailable store stops generation and leaves the manual form usable. That is a better check than clicking the button until it works.

The remaining operational lesson is to track rate-limit and budget failures as separate outcomes. It should be possible to see whether users hit per-IP throttles, shared spending limits, or a provider timeout without logging their workload text.

## 2. A decision that changed

The project originally framed the work as a basic estimator scaffold. The current design separates the report share flow from lead capture. A visitor can create a durable link immediately after seeing the estimate. Email becomes a separate action for receiving a copy, requesting a call, or opting into price alerts. The same public snapshot can be reused when a visitor shares and later emails the result.

The brief clarified why that separation matters. A shareable report needs to work for a colleague or a social crawler even if the owner never supplies an email. Combining email and creation in one required form would reduce distribution and make a provider outage prevent a valid report from being shared. The separated path is more useful to the visitor and easier to reason about when email delivery fails.

The trade-off is that the application needs two related persistence flows, separate quotas, and explicit review of privacy boundaries. Tests exercise report creation without lead details, reuse of a share link, and the ability to open a report when transactional email is not configured. A deploy check must still prove that routes and email settings work on the public origin.

## 3. How the intake prompt evolved

An early failure involved vague model descriptions. A representative regression input is “About 10k monthly support replies on Claude-class models, with a long fixed prompt.” The model family indicates Anthropic, but it does not identify an exact API model or either token count. In the early flow described in the prompt notes, Gemini substituted catalog models for vague model families and sometimes returned full explanations in the inferred field array. It also rejected an overly complex provider response schema before returning any data.

The prompt now shows this ambiguity directly. It names Anthropic, preserves 10,000 monthly requests, marks the inferred provider and task, and keeps the model and token counts null. Exact task and quality values and the live catalog are part of the prompt. The provider schema constrains the response shape, while Zod applies stricter server validation for relationships, ranges, and inference markers. The user reviews rows before any cost estimate runs.

An extraction that guesses a popular model might look finished, but it can attach the wrong unit prices to the workload. Making blanks visible gives users a chance to correct the few inputs that materially change the calculation.

## 4. AI coding tools

The project record shows Codex used for implementation, test execution, document review, debugging, and frontend iterations. Gemini is the application's extraction service. It is separate from the coding assistant and does not decide prices or savings. ImageGen recreated the supplied TokenWise logo for the application. These tools sped up repetitive changes and made it easier to compare behavior across the frontend and the API.

One error surfaced in the logo work. The first generated shell command passed quoted JavaScript through Windows PowerShell to Node. PowerShell stripped quotes and Node rejected the command, so no logo file existed. The missing asset and the syntax error made the failure visible. The corrected command fed the script through standard input. A local HTTP check then confirmed that the PNG was actually served, and the frontend and backend builds passed.

There are parts of the submission that AI cannot verify from the repository alone. Customer interviews require real participants and quotes. Published prices need official provider evidence. A local build cannot prove public deployment health, delivered email, or a green GitHub check on the latest commit. These remain separate evidence checks.

## 5. Self-rating

These are proposed ratings for the author to review against the actual six-day work record.

- **Discipline, 5/10.** The repository has automated verification and organized documentation, while one visible commit provides insufficient evidence of steady work across all six days.
- **Code quality, 8/10.** The typed frontend and backend have separate validation and service boundaries, and unit tests cover cost calculation and API failures.
- **Design sense, 7/10.** The application uses a readable light theme, consistent typography, and a results layout that prioritizes spend, savings, and the next decision.
- **Problem-solving, 8/10.** The implementation handles cache and batch interactions, shared LLM budgets, and useful manual fallback, with reproducible checks for several edge cases.
- **Product thinking, 7/10.** The report can be shared without contact capture and the call offer depends on estimate quality and savings, while interview evidence and acquisition outcomes still need validation.

The scores reflect the repository and visible verification. Revisit them after confirming the deployed flow and collecting firsthand evidence from users. A strong result is an estimate a buyer can explain and use to decide what to test next. The number of features shipped is a secondary measure.

# Pricing sources

Checked 2026-12-16. All token prices below are USD per one million tokens. Input is standard uncached text input. Cache write is the published shortest tier used here, or ordinary input pricing when there is no surcharge. Batch prices use the provider's documented batch rate. A dash means this estimator has no verified rate for that lever.

## OpenAI

| API model | Input | Output | Cache read | Cache write or miss | Batch input / output | Official price | Checked |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| OpenAI GPT-6.3 Astra | 8 | 40 | 0.40 | 10 | 4 / 20 | [OpenAI pricing](https://developers.openai.com/api/docs/pricing?latest-pricing-expanded=true) | 2026-12-16 |
| OpenAI GPT-6.2 Sol | 2 | 10 | 0.10 | 2.50 | 1 / 5 | [OpenAI pricing](https://developers.openai.com/api/docs/pricing?latest-pricing-expanded=true) | 2026-12-16 |
| OpenAI GPT-6 Luna | 0.10 | 0.50 | 0.01 | 0.125 | 0.05 / 0.25 | [OpenAI pricing](https://developers.openai.com/api/docs/pricing?latest-pricing-expanded=true) | 2026-12-16 |

## Anthropic

| API model | Input | Output | Cache read | Cache write or miss | Batch input / output | Official price | Checked |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Anthropic Claude Fable 5.2 | 8 | 40 | 0.20 | 10 | 4 / 20 | [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing) | 2026-12-16 |
| Anthropic Claude Sonnet 5.5 | 2 | 10 | 0.10 | 2.50 | 1 / 5 | [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing) | 2026-12-16 |
| Anthropic Claude Haiku 5.5 | 0.10 | 0.50 | 0.01 | 0.125 | 0.05 / 0.25 | [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing) | 2026-12-16 |

## Google

| API model | Input | Output | Cache read | Cache write or miss | Batch input / output | Official price | Checked |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Google Gemini 4 Carbon | 4 | 20 | 0.20 | 4 | 2 / 10 | [Carbon pricing](https://aistudio.google.com/docs/models/gemini-4-carbon#pricing) | 2026-12-16 |
| Google Gemini 4 Neon | 3 | 15 | 0.15 | 3 | 1.50 / 7.50 | [Neon pricing](https://aistudio.google.com/docs/models/gemini-4-neon#pricing) | 2026-12-16 |
| Google Gemini 4 Hydrogen | 1.50 | 7.50 | 0.075 | 1.50 | 0.75 / 3.75 | [Hydrogen pricing](https://aistudio.google.com/docs/models/gemini-4-hydrogen#pricing) | 2026-12-16 |

## Mistral

| API model | Input | Output | Cache read | Cache write or miss | Batch input / output | Official price | Checked |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Mistral Large 4 | 0.70 | 2.10 | 0.07 | 0.70 | 0.35 / 1.05 | [Large 4 rates](https://docs.mistral.ai/models/mistral-large-4-0), [Mistral batch](https://docs.mistral.ai/inference/batch-processing) | 2026-12-16 |
| Mistral Small 4 | 0.15 | 0.60 | — | — | 0.075 / 0.30 | [Small 4 rates](https://docs.mistral.ai/models/mistral-small-4-0-26-03), [Mistral batch](https://docs.mistral.ai/inference/batch-processing) | 2026-12-16 |
| Mistral Ministral 3 3B | 0.10 | 0.10 | — | — | 0.05 / 0.05 | [Ministral rates](https://docs.mistral.ai/models/ministral-3-3b-25-12), [Mistral batch](https://docs.mistral.ai/inference/batch-processing) | 2026-12-16 |

## DeepSeek

| API model | Input | Output | Cache read | Cache write or miss | Batch input / output | Official price | Checked |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| DeepSeek V4 Pro (peak) | 1.32 | 3.96 | 0.044 | 1.32 | — | [DeepSeek rates](https://api-docs.deepseek.com/quick_start/pricing/) | 2026-12-16 |
| DeepSeek V4.1 Flash (peak) | 0.30 | 1.20 | 0.006 | 0.30 | — | [DeepSeek rates](https://api-docs.deepseek.com/quick_start/pricing/) | 2026-12-16 |
| Fireworks DeepSeek R1 Distill Qwen 1.5B | — | — | — | — | — | [Dedicated-only model](https://fireworks.ai/models/fireworks/deepseek-r1-distill-qwen-1p5b), [Fireworks billing](https://fireworks.ai/pricing) | 2026-12-16 |

## Hosted open weights

| API model | Input | Output | Cache read | Cache write or miss | Batch input / output | Official price | Checked |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| Groq GPT-OSS 120B | 0.33 | 0.71 | 0.17 | 0.33 | 0.165 / 0.355 | [120B rates](https://console.groq.com/docs/model/openai/gpt-oss-120b), [Groq batch](https://console.groq.com/docs/batch) | 2026-12-16 |
| Groq Qwen 3.8 27B Preview | 0.80 | 4.00 | — | — | — | [Qwen rates](https://console.groq.com/docs/model/qwen/qwen3.8-27b) | 2026-12-16 |
| Groq GPT-OSS 20B | 0.17 | 0.36 | 0.09 | 0.17 | 0.085 / 0.18 | [20B rates](https://console.groq.com/docs/model/openai/gpt-oss-20b), [Groq batch](https://console.groq.com/docs/batch) | 2026-12-16 |


The DeepSeek API pricing page lists two first-party models. The third DeepSeek-family entry is a separately hosted dedicated model with no public per-token rate. It cannot produce a complete estimate. This is a catalog coverage limitation to resolve if the assignment requires three independently priced first-party models. [DeepSeek API pricing](https://api-docs.deepseek.com/quick_start/pricing/)

## Eligibility and rate selection

- **OpenAI.** Above 272,000 input tokens, Astra uses $16 / $60 input/output, Sol $4 / $15, and Luna $0.20 / $0.75. Long-context cache reads and writes are 2× their short-context rates. Batch uses half the applicable standard rates, including published batch cache rates. The default 30-minute cache requires a 1,024-token prefix. [Long-context pricing](https://developers.openai.com/api/docs/pricing?context-length=long&latest-pricing-expanded=true) · [Prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching)
- **Anthropic.** Haiku prompts above 100,000 input tokens use $0.50 input, $2.50 output, $0.05 cache read and $0.625 five-minute write. Its batch rates are half those values. The engine uses a 512-token cache floor and the documented combination of batch and cache pricing. [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing) · [Cache requirements](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- **Google.** The Gemini 4 estimates use implicit caching with a 4,096-token prefix floor, without explicit storage fees or write surcharges as of the check date. The published batch cached rates are $0.10, $0.075, and $0.0375 for Carbon, Neon, and Hydrogen. Google documents a cache-write change scheduled for 2027-01-12. Recheck and update the snapshot before using it after that date. [Gemini caching](https://aistudio.google.com/docs/caching)
- **Mistral.** The engine models the verified Large 4 cached rate, using a conservative 1,024-token prefix assumption from the provider's worked example. It keeps caching and batch separate where there is no verified combined rate. [Mistral caching](https://docs.mistral.ai/inference/conversations/advanced/prompt-caching)
- **DeepSeek.** Peak rates give a conservative reference when request timing is unknown. The cache estimate uses complete 64-token blocks and ordinary cache-miss pricing for writes. [DeepSeek rates](https://api-docs.deepseek.com/quick_start/pricing/) · [DeepSeek context caching](https://api-docs.deepseek.com/news/news0802/)
- **Groq.** The GPT-OSS model cards give the cached token rates. The models can use 24-hour batch at half standard price, and Groq explicitly disallows stacking batch and prompt-cache discounts. The cache assumes a non-empty exact prefix on the documented supported models. [Groq batch](https://console.groq.com/docs/batch) · [Groq cache](https://console.groq.com/docs/prompt-caching)

The baseline represents standard list rates before savings. For published long-context tiers the engine selects a band using average input length. Requests that cross the threshold only some of the time will need a real token distribution for an invoice-quality estimate. Account-specific tiers, taxes, tools, storage for separately provisioned caches, region premiums, and contract prices can change actual bills.

Meterline's 20% is the assignment assumption. It applies to the remaining standard-priced input and output in the selected scenario. The cache-hit estimate of 80% is an implementation assumption because the form collects repeated-prefix size and has no measured cache hit rate.

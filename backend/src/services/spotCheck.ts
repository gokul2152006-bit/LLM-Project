import {createHash} from 'node:crypto';
import {z} from 'zod';
import {workloadSchema} from '../validators/workload.js';
import {estimate} from './costEngine.js';
import {incrementQuota, reserveDailyAi} from './intakeQuota.js';

export const spotCheckInput = z.object({
  workload: workloadSchema,
  prompt: z.string().trim().min(1).refine(prompt => Buffer.byteLength(prompt) <= 1200),
}).strict();

const providers = {
  OpenAI: {key: 'OPENAI_API_KEY', url: 'https://api.openai.com/v1/responses'},
  Anthropic: {key: 'ANTHROPIC_API_KEY', url: 'https://api.anthropic.com/v1/messages'},
  'Google Gemini': {key: 'GEMINI_API_KEY', url: 'https://generativelanguage.googleapis.com/v1beta/models/'},
  Mistral: {key: 'MISTRAL_API_KEY', url: 'https://api.mistral.ai/v1/chat/completions'},
  DeepSeek: {key: 'DEEPSEEK_API_KEY', url: 'https://api.deepseek.com/chat/completions'},
  'Hosted open-weight': {key: 'GROQ_API_KEY', url: 'https://api.groq.com/openai/v1/chat/completions'},
} as const;

function adapter(provider: string) {
  const entry = providers[provider as keyof typeof providers];
  const key = entry && process.env[entry.key]?.trim();
  return key ? {...entry, secret: key} : undefined;
}

export function comparisonAvailable() {
  return process.env.SPOT_CHECK_ENABLED === 'true' && Object.keys(providers).some(id => adapter(id));
}

const blocks = z.array(z.object({type: z.string().optional(), text: z.string().optional(), thought: z.boolean().optional()}));
const outputLimit = 512;

async function answer(provider: string, model: string, prompt: string, config: NonNullable<ReturnType<typeof adapter>>) {
  const {secret} = config;
  let url: string = config.url;
  const headers: Record<string, string> = {'Content-Type': 'application/json'};
  let body: unknown;
  const messages = [{role: 'user', content: prompt}];
  if (provider === 'Anthropic') {
    headers['x-api-key'] = secret;
    headers['anthropic-version'] = '2023-06-01';
    body = {model, messages, max_tokens: outputLimit, output_config: {effort: 'low'}};
  } else if (provider === 'Google Gemini') {
    headers['x-goog-api-key'] = secret;
    url += `${encodeURIComponent(model)}:generateContent`;
    body = {contents: [{role: 'user', parts: [{text: prompt}]}], generationConfig: {
      candidateCount: 1, maxOutputTokens: outputLimit, thinkingConfig: {thinkingLevel: 'LOW'},
    }};
  } else {
    headers.Authorization = `Bearer ${secret}`;
    body = provider === 'OpenAI'
      ? {model, input: prompt, store: false, max_output_tokens: outputLimit, reasoning: {effort: 'low'}}
      : {model, messages, ...(provider === 'Hosted open-weight' ? {max_completion_tokens: outputLimit} : {max_tokens: outputLimit}),
        ...(provider === 'DeepSeek' ? {thinking: {type: 'disabled'}} : {})};
  }
  const response = await fetch(url, {method: 'POST', headers, body: JSON.stringify(body),
    redirect: 'error', signal: AbortSignal.timeout(12000)});
  if (!response.ok) return {error: 'The provider could not complete this comparison.'};
  const data: unknown = await response.json();
  let text: string;
  if (provider === 'OpenAI') {
    const parsed = z.object({output: z.array(z.object({type: z.string(), content: blocks.optional()}))}).parse(data);
    text = parsed.output.filter(item => item.type === 'message')
      .flatMap(item => item.content ?? []).filter(item => item.type === 'output_text').map(item => item.text).join('\n');
  } else if (provider === 'Anthropic') {
    text = z.object({content: blocks}).parse(data).content.filter(item => item.type === 'text').map(item => item.text).join('\n');
  } else if (provider === 'Google Gemini') {
    const parsed = z.object({candidates: z.array(z.object({content: z.object({parts: blocks}).optional()})).optional()}).parse(data);
    text = (parsed.candidates?.[0]?.content?.parts ?? []).filter(item => !item.thought).map(item => item.text).join('\n');
  } else {
    const parsed = z.object({choices: z.array(z.object({message: z.object({content: z.string().nullish()})}))}).parse(data);
    text = parsed.choices[0]?.message.content ?? '';
  }
  return text.trim() ? {text: text.slice(0, 12000)} : {error: 'The model returned no visible answer within the output limit.'};
}

export async function compareModels(input: z.infer<typeof spotCheckInput>, ip: string,
  deps = {incrementQuota, reserveDailyAi, answer}) {
  if (!comparisonAvailable()) return {status: 503, body: {error: 'Live comparisons are disabled or have no provider keys configured.'}};
  const [line] = estimate([input.workload]).lines;
  const alternative = line.status === 'priced' && (line.pricedModels.find(model => model.model !== line.current.id)
    ?? line.alternatives.downgrade);
  if (!alternative) return {status: 422, body: {error: 'This workload has no recommended replacement or routing model to compare.'}};
  const current = line.current;
  const first = adapter(current.provider);
  const second = adapter(alternative.provider);
  if (!first || !second) return {status: 503, body: {error: 'A server API key is missing for one of these providers.'}};
  const span = 15 * 60 * 1000;
  const window = Math.floor(Date.now() / span);
  const key = createHash('sha256').update(ip).digest('hex');
  if (!await deps.incrementQuota(`spot:${window}:${key}`, new Date((window + 2) * span), 1, 1)) {
    return {status: 429, body: {error: 'One comparison is allowed per IP every 15 minutes.'}};
  }
  if (!await deps.reserveDailyAi(50)) return {status: 429, body: {error: 'The shared daily AI budget has been reached.'}};
  const [before, after] = await Promise.allSettled([
    deps.answer(current.provider, current.id, input.prompt, first),
    deps.answer(alternative.provider, alternative.model, input.prompt, second),
  ]);
  const result = (entry: typeof before, name: string) => ({
    name, ...(entry.status === 'fulfilled' ? entry.value : {error: 'The provider timed out or returned an invalid response.'}),
  });
  return {status: 200, body: {current: result(before, current.name), recommended: result(after, alternative.name)}};
}

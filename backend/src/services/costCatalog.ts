type Rates = {input: number; output: number; read?: number; write?: number};

export type CostProfile = {
  standard: Rates;
  batch?: Rates;
  long?: {over: number; standard: Rates; batch?: Rates};
  cacheMin?: number;
  cacheStep?: number;
  context: number;
  outputLimit: number;
  source: string;
};

const openAI = 'https://developers.openai.com/api/docs/pricing';
const claude = 'https://platform.claude.com/docs/en/about-claude/pricing';
const deepSeek = 'https://api-docs.deepseek.com/quick_start/pricing/';

const rates = (input: number, output: number, read?: number, write?: number): Rates => ({input, output, read, write});
const half = ({input, output, read, write}: Rates, cacheInBatch: boolean): Rates =>
  rates(input / 2, output / 2, cacheInBatch && read !== undefined ? read / 2 : undefined,
    cacheInBatch && write !== undefined ? write / 2 : undefined);

function openAIProfile(input: number, output: number, read: number): CostProfile {
  const standard = rates(input, output, read, input * 1.25);
  const long = rates(input * 2, output * 1.5, read * 2, input * 2.5);
  return {
    standard, batch: half(standard, true), long: {over: 272000, standard: long, batch: half(long, true)},
    cacheMin: 1024, context: 1048576, outputLimit: 128000, source: openAI,
  };
}

function claudeProfile(standard: Rates): CostProfile {
  return {standard, batch: half(standard, true), cacheMin: 512, context: 1000000, outputLimit: 128000, source: claude};
}

function googleProfile(id: string, input: number, output: number): CostProfile {
  const standard = rates(input, output, input * 0.05, input);
  return {
    standard, batch: half(standard, true), context: 1048576, outputLimit: 65536, cacheMin: 4096,
    source: `https://aistudio.google.com/docs/models/${id}#pricing`,
  };
}

function mistralProfile(id: string, standard: Rates, context: number): CostProfile {
  return {
    standard, batch: half(standard, false), context, outputLimit: context,
    source: `https://docs.mistral.ai/models/${id}`,
    cacheMin: standard.read === undefined ? undefined : 1024,
  };
}

const haikuLong = rates(0.5, 2.5, 0.05, 0.625);
const groq120 = rates(0.33, 0.71, 0.17, 0.33);
const groq20 = rates(0.17, 0.36, 0.09, 0.17);

export const costProfiles: Readonly<Partial<Record<string, CostProfile>>> = {
  'gpt-6.3-astra': openAIProfile(8, 40, 0.4),
  'gpt-6.2-sol': openAIProfile(2, 10, 0.1),
  'gpt-6-luna': openAIProfile(0.1, 0.5, 0.01),
  'claude-fable-5-2': claudeProfile(rates(8, 40, 0.2, 10)),
  'claude-sonnet-5-5': claudeProfile(rates(2, 10, 0.1, 2.5)),
  'claude-haiku-5-5': {
    ...claudeProfile(rates(0.1, 0.5, 0.01, 0.125)),
    long: {over: 100000, standard: haikuLong, batch: half(haikuLong, true)},
  },
  'gemini-4-carbon': googleProfile('gemini-4-carbon', 4, 20),
  'gemini-4-neon': googleProfile('gemini-4-neon', 3, 15),
  'gemini-4-hydrogen': googleProfile('gemini-4-hydrogen', 1.5, 7.5),
  'mistral-large-4-0': mistralProfile('mistral-large-4-0', rates(0.7, 2.1, 0.07, 0.7), 1000000),
  'mistral-small-4-0-26-03': mistralProfile('mistral-small-4-0-26-03', rates(0.15, 0.6), 256000),
  'ministral-3-3b-25-12': mistralProfile('ministral-3-3b-25-12', rates(0.1, 0.1), 256000),
  'deepseek-v4-pro': {standard: rates(1.32, 3.96, 0.044, 1.32), cacheMin: 64, cacheStep: 64, context: 1048576, outputLimit: 384000, source: deepSeek},
  'deepseek-flash': {standard: rates(0.3, 1.2, 0.006, 0.3), cacheMin: 64, cacheStep: 64, context: 1048576, outputLimit: 384000, source: deepSeek},
  'openai/gpt-oss-120b': {standard: groq120, batch: half(groq120, false), cacheMin: 1, context: 131072, outputLimit: 65536, source: 'https://console.groq.com/docs/model/openai/gpt-oss-120b'},
  'qwen/qwen3.8-27b': {standard: rates(0.8, 4), context: 131072, outputLimit: 16384, source: 'https://console.groq.com/docs/model/qwen/qwen3.8-27b'},
  'openai/gpt-oss-20b': {standard: groq20, batch: half(groq20, false), cacheMin: 1, context: 131072, outputLimit: 65536, source: 'https://console.groq.com/docs/model/openai/gpt-oss-20b'},
};

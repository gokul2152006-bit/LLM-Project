type Tier = 'Flagship' | 'Mid-tier' | 'Smallest';

type Model = {
  id: string;
  name: string;
  tier: Tier;
  source: string;
  hosting?: string;
};

type Provider = {
  id: string;
  label: string;
  models: readonly Model[];
};

const openAI = 'https://developers.openai.com/api/docs/models';
const anthropic = 'https://platform.claude.com/docs/en/models/overview';
const google = 'https://aistudio.google.com/docs/models';
const deepSeek = 'https://api-docs.deepseek.com/quick_start/pricing/';
const groq = 'https://console.groq.com/docs/models';

export const providers: readonly Provider[] = [
  {
    id: 'OpenAI',
    label: 'OpenAI',
    models: [
      {id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra', tier: 'Flagship', source: openAI},
      {id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol', tier: 'Mid-tier', source: openAI},
      {id: 'gpt-6-luna', name: 'GPT-6 Luna', tier: 'Smallest', source: openAI},
    ],
  },
  {
    id: 'Anthropic',
    label: 'Anthropic',
    models: [
      {id: 'claude-fable-5-2', name: 'Claude Fable 5.2', tier: 'Flagship', source: anthropic},
      {id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', tier: 'Mid-tier', source: anthropic},
      {id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', tier: 'Smallest', source: anthropic},
    ],
  },
  {
    id: 'Google Gemini',
    label: 'Google Gemini',
    models: [
      {id: 'gemini-4-carbon', name: 'Gemini 4 Carbon', tier: 'Flagship', source: google},
      {id: 'gemini-4-neon', name: 'Gemini 4 Neon', tier: 'Mid-tier', source: google},
      {id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', tier: 'Smallest', source: google},
    ],
  },
  {
    id: 'Mistral',
    label: 'Mistral',
    models: [
      {id: 'mistral-large-4-0', name: 'Mistral Large 4', tier: 'Flagship', source: 'https://docs.mistral.ai/models/mistral-large-4-0'},
      {id: 'mistral-small-4-0-26-03', name: 'Mistral Small 4', tier: 'Mid-tier', source: 'https://docs.mistral.ai/models/mistral-small-4-0-26-03'},
      {id: 'ministral-3-3b-25-12', name: 'Ministral 3 3B', tier: 'Smallest', source: 'https://docs.mistral.ai/models/ministral-3-3b-25-12'},
    ],
  },
  {
    id: 'DeepSeek',
    label: 'DeepSeek',
    models: [
      {id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', tier: 'Flagship', source: deepSeek},
      {id: 'deepseek-flash', name: 'DeepSeek V4.1 Flash', tier: 'Mid-tier', source: deepSeek},
      {
        id: 'accounts/fireworks/models/deepseek-r1-distill-qwen-1p5b',
        name: 'DeepSeek R1 Distill Qwen 1.5B',
        tier: 'Smallest',
        source: 'https://fireworks.ai/models/fireworks/deepseek-r1-distill-qwen-1p5b',
        hosting: 'Fireworks AI on-demand deployment',
      },
    ],
  },
  {
    id: 'Hosted open-weight',
    label: 'Groq (hosted open-weight)',
    models: [
      {id: 'openai/gpt-oss-120b', name: 'GPT-OSS 120B', tier: 'Flagship', source: groq},
      {id: 'qwen/qwen3.8-27b', name: 'Qwen 3.8 27B', tier: 'Mid-tier', source: 'https://console.groq.com/docs/model/qwen/qwen3.8-27b', hosting: 'Groq preview'},
      {id: 'openai/gpt-oss-20b', name: 'GPT-OSS 20B', tier: 'Smallest', source: groq},
    ],
  },
];

export const catalog = {
  checkedOn: '2026-12-16',
  providers,
  models: providers.flatMap(provider =>
    provider.models.map(model => ({...model, provider: provider.id})),
  ),
};

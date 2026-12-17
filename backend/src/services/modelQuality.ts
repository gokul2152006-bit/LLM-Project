export const tasks = ['Chat', 'Classification/extraction', 'Summarisation', 'Code generation', 'RAG/Q&A', 'Agentic/multi-step'] as const;
export const qualityRequirements = ['Must stay frontier', 'Good enough is fine', 'Cheapest that works'] as const;

export type Task = typeof tasks[number];
type Tier = 0 | 1 | 2 | 3;
type TaskTiers = readonly [Tier, Tier, Tier, Tier, Tier, Tier];

// 0 means evidence is insufficient for this task. Order follows tasks.
export const taskTiers: Readonly<Record<string, TaskTiers>> = {
  'gpt-6.3-astra':              [3, 3, 3, 3, 3, 3],
  'gpt-6.2-sol':                [3, 3, 3, 2, 3, 2],
  'gpt-6-luna':                 [2, 2, 2, 1, 2, 1],
  'claude-fable-5-2':           [3, 3, 3, 3, 3, 3],
  'claude-sonnet-5-5':          [3, 3, 3, 2, 3, 2],
  'claude-haiku-5-5':           [2, 2, 2, 1, 2, 1],
  'gemini-4-carbon':            [3, 3, 3, 3, 3, 3],
  'gemini-4-neon':              [3, 3, 3, 3, 3, 3],
  'gemini-4-hydrogen':          [2, 2, 2, 2, 2, 2],
  'mistral-large-4-0':          [2, 2, 2, 2, 2, 2],
  'mistral-small-4-0-26-03':    [2, 2, 2, 1, 2, 1],
  'ministral-3-3b-25-12':       [1, 1, 1, 1, 1, 0],
  'deepseek-v4-pro':            [2, 2, 2, 2, 2, 2],
  'deepseek-flash':             [2, 2, 2, 2, 2, 2],
  'accounts/fireworks/models/deepseek-r1-distill-qwen-1p5b': [0, 0, 0, 1, 0, 0],
  'openai/gpt-oss-120b':        [2, 2, 2, 2, 2, 2],
  'qwen/qwen3.8-27b':           [2, 2, 2, 2, 2, 2],
  'openai/gpt-oss-20b':         [1, 2, 1, 1, 1, 1],
};

export const tierNames = ['Insufficient evidence', 'Basic', 'Balanced', 'Frontier'];
export const tierTradeoffs = [
  'Insufficient task evidence.',
  'Evaluate on simple, bounded examples before switching.',
  'Evaluate difficult and long-tail examples before switching.',
  'Suitable for frontier evaluation. Confirm accuracy on your own workload.',
];

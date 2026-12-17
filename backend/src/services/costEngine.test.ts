import {describe, expect, it} from 'vitest';
import {estimate} from './costEngine.js';
import type {z} from 'zod';
import type {workloadSchema} from '../validators/workload.js';
import {catalog} from './catalog.js';
import {costProfiles} from './costCatalog.js';
import {taskTiers} from './modelQuality.js';

const sample: z.infer<typeof workloadSchema> = {
  provider: 'OpenAI', model: 'gpt-6.3-astra', requests: 1000, inputTokens: 1000, outputTokens: 500,
  task: 'Code generation', quality: 'Must stay frontier', prefix: 0, batch: 0,
};

function priced(workload: Partial<typeof sample>) {
  const [line] = estimate([{...sample, ...workload}]).lines;
  if (line.status !== 'priced') throw new Error(line.reason);
  return line;
}

describe('cost engine', () => {
  it('prices the current model and applies the 20% commitment to plain list charges', () => {
    const line = priced({});
    expect(line.currentMonthly).toBe(28);
    expect(line.levers.committed).toBeCloseTo(line.beforeCommitment * 0.2);
    expect(line.optimizedMonthly).toBeCloseTo(line.beforeCommitment * 0.8);
    expect(line.annualSavings).toBeCloseTo((28 - line.optimizedMonthly) * 12);
  });

  it('uses the selected context band and handles zero or very large valid counts', () => {
    expect(priced({requests: 1, inputTokens: 300000, outputTokens: 1000}).currentMonthly).toBeCloseTo(4.86);
    expect(priced({provider: 'Anthropic', model: 'claude-haiku-5-5', requests: 1, inputTokens: 100001, outputTokens: 100}).currentMonthly)
      .toBeCloseTo(0.0502505);
    expect(priced({inputTokens: 0, outputTokens: 0}).monthlySavings).toBe(0);
    expect(priced({requests: 1e9}).currentMonthly).toBe(28000000);
  });

  it('filters by task quality and context capacity', () => {
    const line = priced({inputTokens: 300000});
    expect(line.options.length).toBeGreaterThan(0);
    expect(line.options.every(option => option.tier === 'Frontier')).toBe(true);
    expect(line.options.some(option => option.model.startsWith('openai/gpt-oss'))).toBe(false);
    expect(line.alternatives.routing).toBeNull();
  });

  it('uses cache rates of the replacement model and a separate commitment base', () => {
    const line = priced({task: 'Classification/extraction', quality: 'Cheapest that works', inputTokens: 2000, outputTokens: 0, prefix: 100});
    expect(line.pricedModels.map(model => model.model)).toEqual(['gpt-6-luna']);
    expect(line.levers.downgrade).toBeCloseTo(15.8);
    expect(line.levers.caching).toBeCloseTo(0.134);
    expect(line.levers.routing).toBe(0);
    expect(line.levers.committed).toBe(0);
    expect(line.optimizedMonthly).toBeCloseTo(0.066);
  });

  it('does not double count Groq cache savings on batch requests', () => {
    const line = priced({provider: 'Hosted open-weight', model: 'openai/gpt-oss-120b',
      inputTokens: 2000, outputTokens: 0, prefix: 100, batch: 50});
    expect(line.levers.batch).toBeCloseTo(0.165);
    expect(line.levers.caching).toBeCloseTo(0.128);
    expect(line.levers.committed).toBeCloseTo(0.0132);
    expect(Object.values(line.levers).reduce((sum, value) => sum + value, 0)).toBeCloseTo(line.monthlySavings);
  });

  it('stacks published batch cache rates and attributes each discounted token once', () => {
    const line = priced({inputTokens: 5000, outputTokens: 0, prefix: 100, batch: 100});
    // The cheapest qualifying replacement is Gemini Neon, whose cached batch input is $0.075.
    expect(line.pricedModels[0].model).toBe('gemini-4-neon');
    expect(line.levers.batch).toBeCloseTo(7.5);
    expect(line.levers.caching).toBeCloseTo(5.7);
    expect(line.levers.committed).toBe(0);
    expect(line.optimizedMonthly).toBeCloseTo(1.8);
    expect(Object.values(line.levers).reduce((sum, value) => sum + value, 0)).toBeCloseTo(line.monthlySavings);
  });

  it('quotes routing as a separate split and applies the provider cache minimum', () => {
    const line = priced({task: 'Classification/extraction', quality: 'Good enough is fine'});
    expect(line.alternatives.routing?.share).toBe(40);
    expect(line.alternatives.routing?.savings).toBeCloseTo((28 - 0.35) * 0.4);
    expect(priced({prefix: 100}).levers.caching).toBe(0);
  });

  it('returns partial totals with a reason for unpriced and out-of-range workloads', () => {
    const model = catalog.models.find(entry => entry.hosting === 'Fireworks AI on-demand deployment');
    if (!model) throw new Error('Expected the dedicated deployment catalog entry');
    const result = estimate([sample, {...sample, provider: model.provider, model: model.id}, {...sample, outputTokens: 200000}]);
    expect(result.lines.map(line => line.status)).toEqual(['priced', 'unpriced', 'unpriced']);
    expect(result.totals.pricedLines).toBe(1);
    expect(result.totals.currentMonthly).toBe(28);
  });

  it('keeps official price and task-tier coverage aligned with the catalog', () => {
    expect(catalog.models.filter(model => !costProfiles[model.id]).map(model => model.hosting))
      .toEqual(['Fireworks AI on-demand deployment']);
    for (const model of catalog.models) {
      expect(taskTiers[model.id]).toHaveLength(6);
    }
  });
});

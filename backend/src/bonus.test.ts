import {afterEach, describe, expect, it, vi} from 'vitest';
import {importUsage} from './services/usageCsv.js';
import {estimate} from './services/costEngine.js';
import {initialPriceWatch, priceRevision, savingsCents} from './services/priceWatch.js';
import {compareModels, spotCheckInput} from './services/spotCheck.js';
import type {LeadInput} from './services/leads.js';

describe('usage CSV import', () => {
  it('groups OpenAI rows by model and calculates monthly requests and weighted averages', () => {
    const csv = '\uFEFFmodel,num_model_requests,input_tokens,output_tokens\r\ngpt-6-luna,10,1000,500\r\ngpt-6-luna,20,8000,900\r\nunknown,2,500,400';
    const result = importUsage(csv, 'OpenAI', 15);
    expect(result.workloads).toMatchObject([{model: 'gpt-6-luna', requests: 60, inputTokens: 300, outputTokens: 47}]);
    expect(result.skipped).toEqual(['unknown']);
  });

  it('combines Anthropic input classes and takes an explicit request count for single-model exports', () => {
    const csv = 'Model ID,uncached_input_tokens,cache_read_input_tokens,cache_creation_input_tokens,output_tokens\n"claude-haiku-5-5",400,500,100,200';
    expect(importUsage(csv, 'Anthropic', 30, 10).workloads)
      .toMatchObject([{model: 'claude-haiku-5-5', requests: 10, inputTokens: 100, outputTokens: 20}]);
    expect(() => importUsage(csv, 'Anthropic', 30)).toThrow(/request-count/);
    expect(() => importUsage(csv.replace('400', '-400'), 'Anthropic', 30, 10)).toThrow(/whole numbers/);
  });
});

const workload: LeadInput['workloads'][number] = {
  provider: 'OpenAI', model: 'gpt-6-luna', requests: 1000, inputTokens: 100, outputTokens: 50,
  task: 'Chat', quality: 'Good enough is fine', prefix: 0, batch: 0,
};

describe('price alerts and spot-check input', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('tracks only opted-in, fully priced reports against a pricing revision', () => {
    const report = {...estimate([workload]), followUp: {kind: 'none' as const}};
    const input: LeadInput = {kind: 'report', submissionId: 'fixture', email: 'reader@example.test', workloads: [workload]};
    expect(initialPriceWatch(input, report)).toBeUndefined();
    expect(initialPriceWatch({...input, priceAlerts: true}, report))
      .toMatchObject({revision: priceRevision, monthlyCents: savingsCents(report.totals.monthlySavings), active: true});
    expect(initialPriceWatch({...input, kind: 'price-drop'}, {...report, totals: {...report.totals, pricedLines: 0}})).toBeUndefined();
  });

  it('validates the byte limit and rejects a caller-selected alternative', () => {
    expect(spotCheckInput.safeParse({workload, prompt: 'a'.repeat(1200)}).success).toBe(true);
    expect(spotCheckInput.safeParse({workload, prompt: 'é'.repeat(601)}).success).toBe(false);
    expect(spotCheckInput.safeParse({workload, prompt: 'Hello', alternative: 'anything'}).success).toBe(false);
  });

  it('runs the current model and the estimate-selected model only after both quotas are reserved', async () => {
    vi.stubEnv('SPOT_CHECK_ENABLED', 'true');
    vi.stubEnv('OPENAI_API_KEY', 'test-key');
    const deps = {
      incrementQuota: vi.fn().mockResolvedValue(true),
      reserveDailyAi: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      answer: vi.fn().mockResolvedValue({text: 'Example response'}),
    };
    const input = {...workload, model: 'gpt-6.3-astra'};
    expect((await compareModels({workload: input, prompt: 'A sample prompt'}, '127.0.0.1', deps)).status).toBe(429);
    expect(deps.answer).not.toHaveBeenCalled();
    expect((await compareModels({workload: input, prompt: 'A sample prompt'}, '127.0.0.1', deps)).status).toBe(200);
    expect(deps.answer.mock.calls.map(call => call.slice(1, 3))).toEqual([
      ['gpt-6.3-astra', 'A sample prompt'], ['gpt-6-luna', 'A sample prompt'],
    ]);
    expect(deps.reserveDailyAi).toHaveBeenCalledWith(50);
  });
});

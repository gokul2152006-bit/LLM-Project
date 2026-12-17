import express from 'express';
import type {Server} from 'node:http';
import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {createIntakeRouter} from './intakeRoute.js';
import {estimateIntakeCents, extractWorkloads} from './services/intake.js';
import {intakeOutput} from './validators/intake.js';

const row = {
  provider: 'OpenAI',
  model: null,
  requests: 40000,
  inputTokens: null,
  outputTokens: null,
  task: 'Chat' as const,
  quality: null,
  prefix: null,
  batch: null,
  inferred: ['task' as const],
};

describe('AI intake output', () => {
  it('counts the full generation request and leaves room for a normal request after 492 cents are reserved', async () => {
    const provider = vi.fn<typeof fetch>().mockResolvedValue(Response.json({totalTokens: 1500}));
    const cents = await estimateIntakeCents('A workload to count.', 'test-key', provider);
    expect(cents).toBe(2);
    expect(492 + cents).toBeLessThanOrEqual(500);
    const [url, options] = provider.mock.calls[0];
    expect(url).toMatch(/:countTokens$/);
    expect(JSON.parse(String(options?.body)).generateContentRequest).toMatchObject({
      model: 'models/gemini-3.1-flash-lite',
      systemInstruction: {parts: [{text: expect.any(String)}]},
      contents: [{role: 'user', parts: [{text: 'A workload to count.'}]}],
      generationConfig: {maxOutputTokens: 8192, responseJsonSchema: expect.any(Object)},
    });
  });

  it('keeps unknowns nullable and accepts valid inferred fields', () => {
    expect(intakeOutput.parse({workloads: [row]})).toEqual({workloads: [row]});
  });

  it.each([
    {...row, model: 'claude-fable-5-2'},
    {...row, requests: '40000'},
    {...row, batch: 101},
    {...row, inferred: ['outputTokens']},
    {...row, inferred: ['task', 'task']},
    {...row, price: 10},
  ])('rejects invalid model output %#', invalid => {
    expect(intakeOutput.safeParse({workloads: [invalid]}).success).toBe(false);
  });

  it('requests structured JSON and parses a provider response', async () => {
    const provider = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      candidates: [{finishReason: 'STOP', content: {parts: [{text: JSON.stringify({workloads: [row]})}]}}],
    }));
    await expect(extractWorkloads('A support bot handles 40k chats monthly.', 'test-key', provider))
      .resolves.toEqual({workloads: [row]});
    const config = JSON.parse(String(provider.mock.calls[0][1]?.body)).generationConfig;
    expect(config).toMatchObject({responseMimeType: 'application/json', candidateCount: 1});
    expect(config.responseJsonSchema.properties.workloads.items.required).toContain('inferred');
  });

  it('rejects malformed JSON and truncated Gemini output', async () => {
    for (const finishReason of ['STOP', 'MAX_TOKENS']) {
      const provider = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
        candidates: [{finishReason, content: {parts: [{text: '{'}]}}],
      }));
      await expect(extractWorkloads('A support bot.', 'test-key', provider)).rejects.toThrow();
    }
  });
});

describe('AI intake API', () => {
  const reserve = vi.fn<NonNullable<Parameters<typeof createIntakeRouter>[0]>>();
  const extract = vi.fn<typeof extractWorkloads>();
  let server: Server;
  let url: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json(), createIntakeRouter(reserve, extract));
    await new Promise<void>((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address');
    url = `http://127.0.0.1:${address.port}/intake`;
  });

  beforeEach(() => {
    vi.stubEnv('AI_INTAKE_ENABLED', 'true');
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    reserve.mockReset().mockResolvedValue('allowed');
    extract.mockReset().mockResolvedValue({workloads: [row]});
  });

  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  });

  function post(description = '40k support chats per month') {
    return fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({description})});
  }

  it('returns editable workload data after reserving quota', async () => {
    const response = await post();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({workloads: [row]});
    expect(reserve.mock.invocationCallOrder[0]).toBeLessThan(extract.mock.invocationCallOrder[0]);
  });

  it('rejects long descriptions and skips the provider when disabled', async () => {
    expect((await post('x'.repeat(3001))).status).toBe(400);
    vi.stubEnv('AI_INTAKE_ENABLED', 'false');
    expect((await post()).status).toBe(503);
    expect(reserve).not.toHaveBeenCalled();
    expect(extract).not.toHaveBeenCalled();
  });

  it('skips the provider on either quota limit or unavailable storage', async () => {
    reserve.mockResolvedValueOnce('budget').mockResolvedValueOnce('ip').mockRejectedValueOnce(new Error());
    const budget = await post();
    expect(budget.status).toBe(429);
    expect((await budget.json()).error).toContain('midnight UTC');
    const ip = await post();
    expect(ip.status).toBe(429);
    const retryAfter = ip.headers.get('Retry-After');
    expect(retryAfter).toMatch(/^\d+$/);
    expect(Number(retryAfter)).toBeLessThanOrEqual(60);
    expect((await ip.json()).error).toContain('manual form');
    expect((await post()).status).toBe(503);
    expect(extract).not.toHaveBeenCalled();
  });

  it('provides manual fallback on provider failure, timeout, and empty output', async () => {
    extract.mockRejectedValueOnce(new Error()).mockRejectedValueOnce(new DOMException('Timed out', 'TimeoutError'))
      .mockResolvedValueOnce({workloads: []});
    for (const status of [502, 504, 422]) {
      const response = await post();
      expect(response.status).toBe(status);
      expect((await response.json()).error).toMatch(/manual form/);
    }
  });
});


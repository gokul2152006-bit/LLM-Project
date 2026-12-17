import type {Server} from 'node:http';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {app} from './app.js';

const sample = {
  provider: 'OpenAI',
  model: 'gpt-6-luna',
  requests: 1000,
  inputTokens: 100,
  outputTokens: 50,
  task: 'Chat',
  quality: 'Good enough is fine',
  prefix: 12.5,
  batch: 25.25,
};

describe('workload input API', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address');
    baseUrl = `http://127.0.0.1:${address.port}/api`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  });

  function validate(workloads: unknown) {
    return fetch(`${baseUrl}/workloads/validate`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({workloads}),
    });
  }

  it('serves six providers with three selectable models each and accepts every catalog pair', async () => {
    const response = await fetch(`${baseUrl}/models`);
    expect(response.status).toBe(200);
    const {providers, models} = await response.json();
    expect(providers.map(({id}: {id: string}) => id)).toEqual([
      'OpenAI', 'Anthropic', 'Google Gemini', 'Mistral', 'DeepSeek', 'Hosted open-weight',
    ]);
    for (const provider of providers) {
      expect(provider.models.map(({tier}: {tier: string}) => tier)).toEqual(['Flagship', 'Mid-tier', 'Smallest']);
      expect(new Set(provider.models.map(({id}: {id: string}) => id)).size).toBe(3);
    }
    expect(models).toHaveLength(18);
    const workloads = models.map(({provider, id}: {provider: string; id: string}) => ({
      ...sample, provider, model: id,
    }));
    const result = await validate(workloads);
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({workloads});
  });

  it('rejects a model from another provider and identifies the second row', async () => {
    const response = await validate([sample, {...sample, provider: 'Anthropic'}]);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({issues: [{path: ['workloads', 1, 'model']}]});
  });

  it('rejects invalid token counts, request counts and percentages', async () => {
    const response = await validate([{...sample, requests: 0, inputTokens: 1.5, batch: 101}]);
    expect(response.status).toBe(400);
    const {issues} = await response.json();
    expect(issues.map(({path}: {path: unknown[]}) => path[2])).toEqual(['requests', 'inputTokens', 'batch']);
  });

  it('requires one to twenty rows', async () => {
    expect((await validate([])).status).toBe(400);
    expect((await validate(Array.from({length: 20}, () => sample))).status).toBe(200);
    expect((await validate(Array.from({length: 21}, () => sample))).status).toBe(400);
  });

  it('calculates costs through the estimate endpoint and reuses input validation', async () => {
    const response = await fetch(`${baseUrl}/estimate`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({workloads: [sample]}),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({totals: {pricedLines: 1}, lines: [{status: 'priced'}]});
  });
});

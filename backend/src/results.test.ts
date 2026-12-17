import {PGlite} from '@electric-sql/pglite';
import express from 'express';
import type {Server} from 'node:http';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {createResultsRouter} from './resultsRoute.js';
import {prepareInterestDb, writeResultInterest} from './services/resultsInterest.js';
import {summarizeResults} from './services/resultsSummary.js';

const empty = {downgrade: 0, caching: 0, batch: 0, routing: 0, committed: 0};

describe('result follow-up', () => {
  it('uses the exact thresholds for complete estimates', () => {
    expect(summarizeResults({...empty, caching: 49.99}, 49.99, true).followUp.kind).toBe('price-drop');
    expect(summarizeResults({...empty, caching: 50}, 50, true).followUp.kind).toBe('none');
    expect(summarizeResults({...empty, caching: 1000}, 1000, true).followUp.kind).toBe('none');
    expect(summarizeResults({...empty, caching: 1000.01}, 1000.01, true).followUp.kind).toBe('meterline-call');
  });

  it('offers price alerts for an efficient stack and avoids a recommendation for a partial estimate', () => {
    expect(summarizeResults({...empty, committed: 70}, 70, true).followUp).toEqual({kind: 'price-drop', alreadyEfficient: true});
    expect(summarizeResults(empty, 0, false).followUp.kind).toBe('none');
    expect(summarizeResults({...empty, routing: 1100}, 1100, false).followUp.kind).toBe('none');
  });

  it('includes all chart contributions and accepts only an HTTPS booking destination', () => {
    const levers = {downgrade: 800, caching: 50, batch: 350, routing: 0, committed: 20};
    const result = summarizeResults(levers, 1220, true, 'https://example.com/schedule');
    expect(result.contributions.map(lever => lever.monthlySavings)).toEqual([800, 50, 350, 0, 20]);
    expect(result.followUp).toMatchObject({kind: 'meterline-call', bookingUrl: 'https://example.com/schedule'});
    expect(summarizeResults(levers, 1220, true, 'javascript:void(0)').followUp).toMatchObject({kind: 'meterline-call', bookingUrl: undefined});
  });
});

describe('results interest API with PostgreSQL', () => {
  let db: PGlite;
  let server: Server;
  let url: string;
  const stack = {provider: 'OpenAI', model: 'gpt-6-luna'};

  beforeAll(async () => {
    db = new PGlite();
    await prepareInterestDb(db);
    const app = express();
    app.use(express.json(), createResultsRouter((interest, ip) => writeResultInterest(db, interest, ip)));
    await new Promise<void>((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address');
    url = `http://127.0.0.1:${address.port}/results/interest`;
  }, 20000);

  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await db?.close();
  });

  function post(data: unknown) {
    return fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)});
  }

  it('validates the stack, privately persists both kinds, deduplicates repeats and limits attempts', async () => {
    const signup = {kind: 'price-drop', email: ' Reader@Example.test ', stack: [stack, stack]};
    expect((await post({...signup, stack: [{...stack, provider: 'DeepSeek'}]})).status).toBe(400);
    expect((await post({...signup, email: 'invalid'})).status).toBe(400);
    expect(await (await post(signup)).json()).toEqual({saved: true});
    expect((await post({...signup, stack: [stack]})).status).toBe(200);
    const request = {...signup, kind: 'meterline-call'};
    for (let index = 0; index < 3; index++) expect((await post(request)).status).toBe(200);
    const limited = await post(request);
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThan(0);
    const stored = await db.query('select kind, email, stack from public.results_interest order by kind');
    expect(stored.rows).toEqual([
      {kind: 'meterline-call', email: 'reader@example.test', stack: [stack]},
      {kind: 'price-drop', email: 'reader@example.test', stack: [stack]},
    ]);
  });
});

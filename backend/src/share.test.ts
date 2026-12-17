import express from 'express';
import {randomUUID} from 'node:crypto';
import type {Server} from 'node:http';
import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {createShareRouter} from './shareRoute.js';
import type {Report} from './services/leads.js';
import type {savePublicReport} from './services/publicReports.js';

const workload = {
  provider: 'OpenAI', model: 'gpt-6-luna', requests: 123456, inputTokens: 900, outputTokens: 80,
  task: 'Chat', quality: 'Good enough is fine', prefix: 0, batch: 0,
};

describe('public report sharing', () => {
  const storage = new Map<string, Report>();
  const reservePublicReport = vi.fn().mockResolvedValue({allowed: true, retryAfter: 60});
  const save = vi.fn<typeof savePublicReport>(async (_workloads, report) => {
    const id = randomUUID();
    storage.set(id, report);
    return id;
  });
  let server: Server;
  let base: string;

  beforeAll(async () => {
    const app = express().use(express.json(), createShareRouter({
      reservePublicReport, savePublicReport: save, readReport: async id => storage.get(id) ?? null,
    }));
    await new Promise<void>((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address');
    base = `http://127.0.0.1:${address.port}`;
  });
  beforeEach(() => {
    vi.stubEnv('PUBLIC_APP_URL', 'https://tokenwise.example.test');
    reservePublicReport.mockClear().mockResolvedValue({allowed: true, retryAfter: 60});
    save.mockClear();
  });
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  });

  async function create(body: unknown = {workloads: [workload]}) {
    return fetch(`${base}/api/reports`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  }

  it('creates unique report links without a lead and renders metadata and volume in initial HTML', async () => {
    const response = await create();
    expect(response.status).toBe(201);
    const link = await response.json();
    expect(link.reportUrl).toBe(`https://tokenwise.example.test/reports/${link.id}`);
    expect((await (await create()).json()).id).not.toBe(link.id);
    const page = await fetch(base + link.reportPath);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html).toContain(`<meta property="og:image" content="${link.reportUrl}/og.png">`);
    expect(html).toContain('123,456 requests/mo');
    expect(html).toContain('GPT-6 Luna');
    expect(html).toContain('Projected annual savings');
    expect(html).toContain('Estimate my workload');
    expect(save.mock.lastCall?.[1].followUp).toEqual({kind: 'none'});
  });

  it('renders a 1200×630 PNG from the saved report and gives unknown links a 404', async () => {
    const link = await (await create()).json();
    const card = await fetch(`${base}${link.reportPath}/og.png`);
    expect(card.status).toBe(200);
    expect(card.headers.get('Content-Type')).toBe('image/png');
    const bytes = Buffer.from(await card.arrayBuffer());
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(bytes.readUInt32BE(16)).toBe(1200);
    expect(bytes.readUInt32BE(20)).toBe(630);
    expect((await fetch(`${base}/reports/${randomUUID()}`)).status).toBe(404);
  });

  it('rejects contact fields and rate-limits creation before saving', async () => {
    expect((await create({workloads: [workload], email: 'private@example.test'})).status).toBe(400);
    expect(reservePublicReport).not.toHaveBeenCalled();
    reservePublicReport.mockResolvedValueOnce({allowed: false, retryAfter: 30});
    const limited = await create();
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBe('30');
    expect(save).not.toHaveBeenCalled();
  });
});

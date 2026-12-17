import express from 'express';
import {randomUUID} from 'node:crypto';
import type {Server} from 'node:http';
import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {createLeadRouter} from './leadRoute.js';
import {sendReportEmail} from './services/reportEmail.js';
import type {LeadInput, Report} from './services/leads.js';

const workload: LeadInput['workloads'][number] = {
  provider: 'OpenAI', model: 'gpt-6-luna', requests: 1000, inputTokens: 100, outputTokens: 50,
  task: 'Chat', quality: 'Good enough is fine', prefix: 0, batch: 0,
};
const contact: LeadInput = {
  submissionId: randomUUID(), kind: 'report', email: 'reader@example.test',
  company: 'Example Co', role: 'Engineer', spendBand: '100-999', workloads: [workload],
};

describe('lead API', () => {
  const reportId = randomUUID();
  const sharedId = randomUUID();
  const reserveLead = vi.fn().mockResolvedValue({allowed: true, retryAfter: 100});
  const storeLead = vi.fn(async (input: LeadInput, report: Report) => ({
    _id: input.submissionId, reportId, fingerprint: 'test-fixture', kind: input.kind,
    email: input.email, company: input.company, role: input.role, spendBand: input.spendBand,
    sharedReportId: input.sharedReportId, report, createdAt: new Date(),
  }));
  const sendEmail = vi.fn<typeof sendReportEmail>().mockResolvedValue('not-configured');
  const markEmail = vi.fn().mockResolvedValue(undefined);
  const readReport = vi.fn().mockImplementation(async (id: string) =>
    id === reportId ? storeLead.mock.lastCall?.[1] ?? null : null);
  let server: Server;
  let url: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json(), createLeadRouter({reserveLead, storeLead, readReport,
      sendReportEmail: sendEmail, markReportEmailAccepted: markEmail}, async id => id === sharedId));
    await new Promise<void>((resolve, reject) => {
      server = app.listen(0, '127.0.0.1', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address');
    url = `http://127.0.0.1:${address.port}`;
  });
  beforeEach(() => {
    vi.clearAllMocks();
    reserveLead.mockResolvedValue({allowed: true, retryAfter: 100});
    sendEmail.mockResolvedValue('not-configured');
  });
  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  });
  function submit(body: unknown) {
    return fetch(`${url}/leads`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  }

  it('stores optional details separately and returns a report link even without email configured', async () => {
    const response = await submit(contact);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({saved: true, reportPath: `/reports/${reportId}`, emailStatus: 'not-configured'});
    expect(storeLead.mock.lastCall?.[0]).toMatchObject({email: contact.email, company: contact.company, role: contact.role, spendBand: contact.spendBand});
    const report = await fetch(`${url}/reports/${reportId}`);
    expect(report.status).toBe(200);
    expect(report.headers.get('Cache-Control')).toBe('no-store');
    const result = await report.json();
    expect(result).toMatchObject({totals: {pricedLines: 1}, followUp: {kind: 'none'}});
    for (const value of [contact.email, contact.company, contact.role, contact.spendBand]) {
      expect(JSON.stringify(result)).not.toContain(value);
    }
  });

  it('saves before attempting email and marks provider acceptance', async () => {
    sendEmail.mockResolvedValueOnce('accepted');
    expect(await (await submit(contact)).json()).toMatchObject({emailStatus: 'accepted'});
    expect(storeLead.mock.invocationCallOrder[0]).toBeLessThan(sendEmail.mock.invocationCallOrder[0]);
    expect(sendEmail).toHaveBeenCalledWith(contact.email, reportId);
    expect(markEmail).toHaveBeenCalledWith(contact.submissionId);
  });

  it('reuses the share URL for email and scopes the send key to the individual lead', async () => {
    sendEmail.mockResolvedValueOnce('accepted');
    const result = await (await submit({...contact, sharedReportId: sharedId})).json();
    expect(result).toMatchObject({reportPath: `/reports/${sharedId}`, emailStatus: 'accepted'});
    expect(sendEmail).toHaveBeenCalledWith(contact.email, sharedId, expect.any(Function), reportId);
    expect((await submit({...contact, sharedReportId: randomUUID()})).status).toBe(400);
  });

  it('rejects oversized fields, enforces quota before writing, and rejects unknown report IDs', async () => {
    expect((await submit({...contact, company: 'a'.repeat(101)})).status).toBe(400);
    expect(reserveLead).not.toHaveBeenCalled();
    reserveLead.mockResolvedValueOnce({allowed: false, retryAfter: 100});
    const limited = await submit(contact);
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBe('100');
    expect(storeLead).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
    expect((await fetch(`${url}/reports/${randomUUID()}`)).status).toBe(404);
  });
});

describe('Resend report email', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('sends the saved link with a report-scoped idempotency key and recognises acknowledgement', async () => {
    vi.stubEnv('EMAIL_ENABLED', 'true');
    vi.stubEnv('EMAIL_FROM', 'TokenWise <reports@example.test>');
    vi.stubEnv('PUBLIC_APP_URL', 'https://tokenwise.example.test');
    vi.stubEnv('RESEND_API_KEY', 'test-key');
    const reportId = randomUUID();
    const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json({id: 'test-ack'}));
    await expect(sendReportEmail(contact.email, reportId, request)).resolves.toBe('accepted');
    const [, sent] = request.mock.calls[0];
    expect(sent?.headers).toMatchObject({'Idempotency-Key': `tokenwise-report/${reportId}`});
    expect(JSON.parse(String(sent?.body))).toMatchObject({to: [contact.email], text: expect.stringContaining(`https://tokenwise.example.test/reports/${reportId}`)});
    request.mockResolvedValueOnce(new Response(null, {status: 403}));
    await expect(sendReportEmail(contact.email, reportId, request)).resolves.toBe('provider-restricted');
    request.mockResolvedValueOnce(Response.json({message: 'The example.com domain is not verified.'}, {status: 403}));
    await expect(sendReportEmail(contact.email, reportId, request)).resolves.toBe('sender-unverified');
    request.mockResolvedValueOnce(Response.json({message: 'You can only send testing emails to your own email address.'}, {status: 403}));
    await expect(sendReportEmail(contact.email, reportId, request)).resolves.toBe('test-recipient-only');
  });
});

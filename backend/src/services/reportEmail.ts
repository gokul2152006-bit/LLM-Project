export type EmailStatus = 'accepted' | 'not-configured' | 'sender-unverified' | 'test-recipient-only' | 'provider-restricted' | 'provider-rate-limited' | 'failed';

export async function sendReportEmail(to: string, reportId: string, request = fetch, emailId = reportId): Promise<EmailStatus> {
  return sendTokenWiseEmail(to, 'Your TokenWise cost report', `tokenwise-report/${emailId}`, origin => {
    const reportUrl = new URL(`/reports/${reportId}`, origin).href;
    return `Open your TokenWise cost report:\n${reportUrl}\n\nAnyone with the link can view the estimate. Share it only with people you want to see it.`;
  }, request);
}

export async function sendTokenWiseEmail(to: string, subject: string, idempotencyKey: string,
  text: (origin: URL) => string, request = fetch): Promise<EmailStatus> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  const base = process.env.PUBLIC_APP_URL?.trim();
  if (process.env.EMAIL_ENABLED !== 'true' || !apiKey || !from || !base || !URL.canParse(base)) return 'not-configured';
  const origin = new URL(base);
  if (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && origin.hostname === 'localhost' && process.env.NODE_ENV !== 'production')) {
    return 'not-configured';
  }
  try {
    const response = await request('https://api.resend.com/emails', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`,
        'Idempotency-Key': idempotencyKey},
      redirect: 'error',
      signal: AbortSignal.timeout(7000),
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text: text(origin),
      }),
    });
    if (!response.ok) {
      if (response.status === 429) return 'provider-rate-limited';
      const error: {message?: unknown} = await response.json().catch(() => ({}));
      const message = typeof error.message === 'string' ? error.message.toLowerCase() : '';
      if (response.status === 403) {
        if (message.includes('only send testing emails')) return 'test-recipient-only';
        if (message.includes('domain is not verified') || message.includes('verify your domain')) return 'sender-unverified';
      }
      if (response.status === 401 || response.status === 403) return 'provider-restricted';
      return 'failed';
    }
    const accepted: {id?: unknown} = await response.json();
    return typeof accepted.id === 'string' && accepted.id.length > 0 ? 'accepted' : 'failed';
  } catch {
    return 'failed';
  }
}

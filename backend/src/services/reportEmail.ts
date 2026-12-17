export type EmailStatus = 'accepted' | 'not-configured' | 'failed';

export async function sendReportEmail(to: string, reportId: string, request = fetch, emailId = reportId): Promise<EmailStatus> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  const base = process.env.PUBLIC_APP_URL?.trim();
  if (process.env.EMAIL_ENABLED !== 'true' || !apiKey || !from || !base || !URL.canParse(base)) return 'not-configured';
  const origin = new URL(base);
  if (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && origin.hostname === 'localhost' && process.env.NODE_ENV !== 'production')) {
    return 'not-configured';
  }
  const reportUrl = new URL(`/reports/${reportId}`, origin).href;
  try {
    const response = await request('https://api.resend.com/emails', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`,
        'Idempotency-Key': `tokenwise-report/${emailId}`},
      redirect: 'error',
      signal: AbortSignal.timeout(7000),
      body: JSON.stringify({
        from,
        to: [to],
        subject: 'Your TokenWise cost report',
        text: `Open your TokenWise cost report:\n${reportUrl}\n\nAnyone with the link can view the estimate. Share it only with people you want to see it.`,
      }),
    });
    if (!response.ok) return 'failed';
    const accepted: {id?: unknown} = await response.json();
    return typeof accepted.id === 'string' && accepted.id.length > 0 ? 'accepted' : 'failed';
  } catch {
    return 'failed';
  }
}

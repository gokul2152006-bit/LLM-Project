import {useEffect, useRef, useState} from 'react';
import type {FormEvent} from 'react';
import type {workloadPayload} from './workloadDraft';

export type Workloads = ReturnType<typeof workloadPayload>;
type Props = {
  kind: 'report' | 'meterline-call' | 'price-drop';
  workloads: Workloads;
  action: string;
  reportIdForEmail: () => Promise<string | undefined>;
  onSaved: (path: string) => void;
};
const emailMessages = {
  accepted: 'Resend accepted your report email.',
  'not-configured': 'Email delivery needs server configuration. Your report link is ready below.',
  'sender-unverified': 'Resend rejected the sender domain. Set EMAIL_FROM to an address on a verified Resend domain, then retry.',
  'test-recipient-only': 'The Resend test sender can only email the address on your Resend account. Configure a verified sender to email other recipients.',
  'provider-restricted': 'Resend rejected the email credentials or sending permissions. Check the server API key and its allowed sending domain, then retry.',
  'provider-rate-limited': 'Resend is limiting email sends. Open your report below or retry later.',
  failed: 'The report is ready. Email delivery could not be confirmed.',
};
type Receipt = {reportPath: string; emailStatus: keyof typeof emailMessages; priceAlertsSubscribed?: boolean};

export default function ReportLeadForm({kind, workloads, action, reportIdForEmail, onSaved}: Props) {
  const [details, setDetails] = useState({email: '', company: '', role: '', spendBand: ''});
  const [pending, setPending] = useState(false);
  const [priceAlerts, setPriceAlerts] = useState(false);
  const [receipt, setReceipt] = useState<Receipt>();
  const [error, setError] = useState('');
  const submission = useRef<{id: string; reportId: Promise<string | undefined>} | undefined>(undefined);
  const confirmation = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (receipt) confirmation.current?.focus();
  }, [receipt]);

  function update(key: keyof typeof details, value: string) {
    submission.current = undefined;
    setDetails(previous => ({...previous, [key]: value}));
    setError('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !details.email.trim()) return;
    submission.current ??= {id: crypto.randomUUID(), reportId: reportIdForEmail().catch(() => undefined)};
    const {id, reportId} = submission.current;
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          submissionId: id, sharedReportId: await reportId, kind, workloads, email: details.email.trim(),
          company: details.company.trim() || undefined,
          role: details.role.trim() || undefined,
          spendBand: details.spendBand || undefined,
          priceAlerts: priceAlerts || undefined,
        }),
        signal: AbortSignal.timeout(20000),
      });
      const data = await response.json();
      if (!response.ok || data.saved !== true) {
        setError(data.error ?? 'Could not save your report. Please try again.');
        return;
      }
      setReceipt(data);
      onSaved(data.reportPath);
    } catch {
      setError('Could not reach the report service. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="results-interest" onSubmit={save}>
      {receipt ? (
        <>
          <div ref={confirmation} tabIndex={-1} className="results-confirmation" role="status">
            <p>{kind === 'meterline-call' ? 'Call request and report saved.' : kind === 'price-drop'
              ? 'Price-drop signup and report saved.' : 'Report saved.'}{' '}
              {emailMessages[receipt.emailStatus] ?? emailMessages.failed}</p>
            <a className="results-cta-link" href={receipt.reportPath}>Open saved report</a>
            {receipt.priceAlertsSubscribed === true && <p>Price alerts are on for this report.</p>}
            {receipt.priceAlertsSubscribed === false && <p>Price alerts need a fully priced estimate.</p>}
          </div>
          {receipt.emailStatus !== 'accepted' && <button disabled={pending}>{pending ? 'Sending…' : 'Retry the report email'}</button>}
        </>
      ) : (
        <>
          <div className="field-grid">
            <label>Email address<input type="email" autoComplete="email" maxLength={254} required
              value={details.email} disabled={pending} onChange={event => update('email', event.target.value)} /></label>
            <label>Company (optional)<input autoComplete="organization" maxLength={100}
              value={details.company} disabled={pending} onChange={event => update('company', event.target.value)} /></label>
            <label>Role (optional)<input autoComplete="organization-title" maxLength={100}
              value={details.role} disabled={pending} onChange={event => update('role', event.target.value)} /></label>
            <label>Monthly LLM spend (optional)<select value={details.spendBand} disabled={pending}
              onChange={event => update('spendBand', event.target.value)}>
              <option value="">Select a range</option>
              <option value="under-100">Under $100</option>
              <option value="100-999">$100–$999</option>
              <option value="1000-9999">$1,000–$9,999</option>
              <option value="10000-plus">$10,000 or more</option>
            </select></label>
          </div>
          <p className="results-booking-note">Anyone with the link can view the saved estimate. Your contact details stay private.</p>
          {kind !== 'price-drop' && <label className="alert-opt-in"><input type="checkbox" checked={priceAlerts} disabled={pending}
            onChange={event => { submission.current = undefined; setPriceAlerts(event.target.checked); }} /> Email me when pricing changes my estimated savings</label>}
          <button disabled={pending}>{pending ? 'Saving…' : action}</button>
        </>
      )}
      {error && <p role="alert" className="results-error">{error}</p>}
    </form>
  );
}

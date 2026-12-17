import ReportLeadForm from './ReportLeadForm';
import type {Workloads} from './ReportLeadForm';

export type FollowUp = {kind: 'none'} | {kind: 'price-drop'; alreadyEfficient: boolean}
  | {kind: 'meterline-call'; bookingUrl?: string};

type Props = {
  followUp: FollowUp;
  workloads: Workloads;
  monthlySavings: string;
  reportIdForEmail: () => Promise<string | undefined>;
  onSaved: (path: string) => void;
};

export default function ResultsFollowUp({followUp, workloads, monthlySavings, reportIdForEmail, onSaved}: Props) {
  const isCall = followUp.kind === 'meterline-call';
  const isAlert = followUp.kind === 'price-drop';
  const bookingUrl = isCall ? followUp.bookingUrl : undefined;
  return (
    <section className={isCall ? 'results-followup results-followup--call' : 'results-followup'} aria-labelledby="results-followup-heading">
      <h2 id="results-followup-heading">{isCall ? 'Capture more with Meterline' : isAlert ? 'Get notified when prices drop' : 'Save your cost report'}</h2>
      {isCall && <p>Your estimated savings are <strong>{monthlySavings} per month</strong>. Talk to Meterline about using routing and committed capacity on your workload.</p>}
      {isAlert && <p>{followUp.alreadyEfficient
        ? 'Your setup looks efficient for the workload you entered. The estimate found no material savings from model changes, caching, batch pricing, or routing.'
        : `The estimated savings are ${monthlySavings} per month. A switch may be worth revisiting when prices change.`}</p>}
      {bookingUrl && <p><a className="results-cta-link" href={bookingUrl} target="_blank" rel="noreferrer">Book a call with Meterline</a></p>}
      <ReportLeadForm kind={bookingUrl ? 'report' : followUp.kind === 'none' ? 'report' : followUp.kind} workloads={workloads}
        reportIdForEmail={reportIdForEmail} onSaved={onSaved}
        action={bookingUrl || followUp.kind === 'none' ? 'Email me the report' : isCall ? 'Request a call and save report' : 'Tell me when prices drop for my stack'} />
    </section>
  );
}

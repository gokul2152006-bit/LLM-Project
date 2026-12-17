import {useRef, useState} from 'react';
import ResultsFollowUp from './ResultsFollowUp';
import SpotCheck from './SpotCheck';
import type {FollowUp} from './ResultsFollowUp';
import type {Workloads} from './ReportLeadForm';
import ShareEstimate from './ShareEstimate';
import type {ShareLink} from './ShareEstimate';

type Option = {
  name: string;
  provider: string;
  model: string;
  tier: string;
  list: number;
  inputPrice: number;
  outputPrice: number;
  source: string;
  tradeoff: string;
};

const leverNames = {
  downgrade: 'Model switch',
  routing: 'Routing',
  batch: 'Batch pricing',
  caching: 'Prompt caching',
  committed: 'Meterline committed capacity',
};

type Line = {
  line: number;
  task: string;
  current: {id: string; name: string; provider: string; source: string};
  volume?: {requests: number; inputTokens: number; outputTokens: number};
  options: Option[];
  reason: string;
} & ({
  status: 'unpriced';
} | {
  status: 'priced';
  currentMonthly: number;
  optimizedMonthly: number;
  beforeCommitment: number;
  monthlySavings: number;
  annualSavings: number;
  recommendation: string;
  qualityNote?: string;
  levers: Record<keyof typeof leverNames, number>;
  alternatives: {
    downgrade: (Option & {savings: number}) | null;
    routing: (Option & {savings: number; share: number}) | null;
  };
  routingAssumption: string;
  pricedModels: Option[];
});

export type Estimate = {
  checkedOn: string;
  order: string[];
  lines: Line[];
  totals: {pricedLines: number; currentMonthly: number; optimizedMonthly: number; monthlySavings: number; annualSavings: number};
  contributions: {id: keyof typeof leverNames; label: string; monthlySavings: number}[];
  followUp: FollowUp;
};

const currency = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});
const tokenRate = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 5});
const money = (value: number) => value > 0 && value < 0.005 ? '< $0.01' : currency.format(value);

export default function CostEstimate({result, onEdit, workloads}: {result: Estimate; onEdit?: () => void; workloads?: Workloads}) {
  const {totals, lines} = result;
  const [share, setShare] = useState<ShareLink>();
  const shareRequest = useRef<Promise<ShareLink> | undefined>(undefined);
  const canReuseReport = useRef(false);
  const maxContribution = Math.max(0, ...result.contributions.map(lever => lever.monthlySavings));

  async function createShare() {
    if (shareRequest.current) return shareRequest.current;
    shareRequest.current = (async () => {
      const response = await fetch('/api/reports', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({workloads}), signal: AbortSignal.timeout(12000),
      });
      const data = await response.json();
      if (!response.ok || !data.reportUrl || !data.id) throw new Error(data.error ?? 'Could not create the report link.');
      canReuseReport.current = true;
      setShare(data);
      return data as ShareLink;
    })().catch(error => {
      shareRequest.current = undefined;
      throw error;
    });
    return shareRequest.current;
  }

  async function reportIdForEmail() {
    // A prior successful email can also supply a legacy report link.
    if (shareRequest.current && !canReuseReport.current) {
      const link = await shareRequest.current;
      return canReuseReport.current ? link.id : undefined;
    }
    return (await createShare()).id;
  }

  function useSavedLink(path: string) {
    if (shareRequest.current) return;
    const link = {id: path.split('/').at(-1) ?? '', reportPath: path, reportUrl: new URL(path, location.origin).href};
    shareRequest.current = Promise.resolve(link);
    setShare(link);
  }

  return (
    <section id="estimate" className="estimate" aria-labelledby="estimate-heading">
      <div className="estimate-heading">
        <div>
          <h1 id="estimate-heading" tabIndex={-1}>Your cost estimate</h1>
          <p>USD · Published pricing checked {result.checkedOn}.</p>
        </div>
        {onEdit ? <button type="button" className="secondary" onClick={onEdit}>Edit workloads</button>
          : <a href="/">Estimate another workload</a>}
      </div>
      {totals.pricedLines < lines.length && <p>Totals cover {totals.pricedLines} of {lines.length} workloads with a supported price and token counts.</p>}
      {totals.pricedLines > 0 && (
        <dl className="estimate-totals">
          <div><dt>Current monthly spend</dt><dd>{money(totals.currentMonthly)}</dd></div>
          <div><dt>Optimised monthly spend</dt><dd>{money(totals.optimizedMonthly)}</dd></div>
          <div className="estimate-savings"><dt>Projected annual savings</dt><dd>{money(totals.annualSavings)}</dd></div>
        </dl>
      )}
      {workloads && <ShareEstimate link={share} createLink={createShare} />}
      {workloads && result.followUp.kind === 'meterline-call' &&
        <ResultsFollowUp followUp={result.followUp} workloads={workloads} monthlySavings={money(totals.monthlySavings)}
          reportIdForEmail={reportIdForEmail} onSaved={useSavedLink} />}
      {totals.pricedLines > 0 && (
        <figure className="savings-chart">
          <figcaption>
            <h2>Monthly savings by lever</h2>
            <p>{maxContribution > 0 ? `Total estimated savings of ${money(totals.monthlySavings)} per month across priced workloads.` : 'The estimate found no measurable savings for these workloads.'}</p>
          </figcaption>
          <ul>
            {result.contributions.map(lever => (
              <li key={lever.id} className={`savings-bar savings-bar--${lever.id}`}>
                <span>{lever.label}</span>
                <span className="savings-bar-track" aria-hidden="true">
                  <span className="savings-bar-fill" style={{width: `${maxContribution > 0 ? 100 * lever.monthlySavings / maxContribution : 0}%`}} />
                </span>
                <strong>{money(lever.monthlySavings)}</strong>
              </li>
            ))}
          </ul>
        </figure>
      )}
      {workloads && totals.pricedLines > 0 && result.followUp.kind !== 'meterline-call' &&
        <ResultsFollowUp followUp={result.followUp} workloads={workloads} monthlySavings={money(totals.monthlySavings)}
          reportIdForEmail={reportIdForEmail} onSaved={useSavedLink} />}
      <h2 className="workload-breakdown-heading">Workload breakdown</h2>
      {lines.map(line => (
        <article className="estimate-line" key={line.line}>
          <h3>Workload {line.line} · {line.current.name}</h3>
          <p>{line.task} · <a href={line.current.source} target="_blank" rel="noreferrer">Current model pricing</a></p>
          {line.volume && <p>{line.volume.requests.toLocaleString('en-US')} requests per month</p>}
          {line.status === 'priced' && (
            <>
              <dl className="estimate-line-summary">
                <div><dt>Current model and cost</dt><dd>{line.current.name}<small>{money(line.currentMonthly)} / month</small></dd></div>
                <div><dt>Recommended change</dt><dd>{line.recommendation}<small>{money(line.optimizedMonthly)} / month</small></dd></div>
                <div><dt>Monthly savings</dt><dd>{money(line.monthlySavings)}</dd></div>
              </dl>
              <p>{line.reason}</p>
              {line.qualityNote && <p>{line.qualityNote}</p>}
              <details className="line-levers">
                <summary>Applied monthly savings for this workload</summary>
              <dl className="lever-list">
                {(Object.entries(leverNames) as [keyof typeof leverNames, string][]).map(([key, name]) => (
                  <div key={key}><dt>{name}</dt><dd>{money(line.levers[key])}</dd></div>
                ))}
              </dl>
              <p className="field-note">Before committed capacity {money(line.beforeCommitment)}/month. Meterline assumes 20% off remaining standard list-priced tokens.</p>
              <p className="field-note">Prices used for {line.pricedModels.map((model, index) => (
                <span key={model.model}>{index > 0 && ', '}<a href={model.source} target="_blank" rel="noreferrer">{model.name}</a></span>
              ))}.</p>
              </details>
              <details>
                <summary>Standalone switch and routing scenarios</summary>
                <p>{line.alternatives.downgrade
                  ? `Switch all requests to ${line.alternatives.downgrade.name} for ${money(line.alternatives.downgrade.savings)} monthly list-price savings.`
                  : 'No alternate model meets the task tier at an equal or lower list cost.'}</p>
                <p>{line.alternatives.routing
                  ? `Route ${line.alternatives.routing.share.toFixed(1)}% to ${line.alternatives.routing.name} for ${money(line.alternatives.routing.savings)} monthly list-price savings.`
                  : 'No smaller model can be routed to within the selected constraints.'}</p>
                <p className="field-note">{line.routingAssumption}</p>
              </details>
            </>
          )}
          {line.status === 'unpriced' && <p>{line.reason}</p>}
          {workloads?.[line.line - 1] && (
            <SpotCheck workload={workloads[line.line - 1]} lineNumber={line.line}
              alternative={line.status === 'priced' ? (line.pricedModels.find(model => model.model !== line.current.id)
                ?? line.alternatives.downgrade)?.name : undefined} />
          )}
          <h4>Top model options by monthly list cost</h4>
          {line.options.length ? (
            <div className="estimate-table-wrap">
              <table className="estimate-table">
                <thead><tr><th scope="col">Model</th><th scope="col">Task tier</th><th scope="col">Input / output per 1M</th><th scope="col">Monthly list cost</th><th scope="col">Trade-off</th></tr></thead>
                <tbody>
                  {line.options.map(option => (
                    <tr key={option.model}>
                        <th scope="row"><a href={option.source} target="_blank" rel="noreferrer">{option.name}</a><small>{option.provider}</small></th>
                      <td>{option.tier}</td>
                      <td>{tokenRate.format(option.inputPrice)} / {tokenRate.format(option.outputPrice)}</td>
                      <td>{money(option.list)}</td>
                      <td>{option.tradeoff}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p>No priced model meets the selected tier and token limits.</p>}
        </article>
      ))}
      <details>
        <summary>How the levers are applied</summary>
        <ol>{result.order.map(step => <li key={step}>{step}</li>)}</ol>
        <p className="field-note mt-3">Estimates use the supplied average tokens per request, including billed reasoning tokens where applicable. Quality tiers are screening judgments based on public evidence. Verify recommendations on your own examples.</p>
      </details>
    </section>
  );
}

import {useEffect, useLayoutEffect, useState} from 'react';
import type {FormEvent} from 'react';
import Intake from './Intake';
import CostEstimate from './CostEstimate';
import type {Estimate} from './CostEstimate';
import {blank, fromSuggestion, isUntouched, maxWorkloads, numberFields, restore, storageKey, workloadPayload} from './workloadDraft';
import type {Row, Suggestion, WorkloadField} from './workloadDraft';

type Model = {
  id: string;
  name: string;
  tier: string;
  source: string;
  hosting?: string;
};

type Provider = {id: string; label: string; models: Model[]};
type Catalog = {checkedOn: string; providers: Provider[]};
type Issue = {path: (string | number)[]; message: string};
type ValidationResponse = {error?: string; issues?: Issue[]};

const options = [
  ['task', 'Task type', ['Chat', 'Classification/extraction', 'Summarisation', 'Code generation', 'RAG/Q&A', 'Agentic/multi-step']],
  ['quality', 'Quality requirement', ['Must stay frontier', 'Good enough is fine', 'Cheapest that works']],
] as const;

export default function App() {
  const [rows, setRows] = useState(restore);
  const [catalog, setCatalog] = useState<Catalog>();
  const [catalogError, setCatalogError] = useState(false);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [storageError, setStorageError] = useState(false);
  const [message, setMessage] = useState('');
  const [issues, setIssues] = useState<Issue[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [reviewNotice, setReviewNotice] = useState('');
  const [estimate, setEstimate] = useState<Estimate>();

  useEffect(() => {
    if (estimate) document.getElementById('estimate-heading')?.focus();
  }, [estimate]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCatalog() {
      try {
        const response = await fetch('/api/models', {signal: controller.signal, cache: 'no-store'});
        if (!response.ok) throw new Error('Catalog request failed');
        const data: Catalog = await response.json();
        if (!data.providers?.length) throw new Error('Catalog is empty');
        if (!controller.signal.aborted) setCatalog(data);
      } catch {
        if (!controller.signal.aborted) setCatalogError(true);
      }
    }
    void loadCatalog();
    return () => controller.abort();
  }, [catalogAttempt]);

  useLayoutEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(rows));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [rows]);

  function replaceRows(change: (current: Row[]) => Row[]) {
    setRows(change);
    setMessage('');
    setIssues([]);
    setEstimate(undefined);
  }

  function update(id: string, key: WorkloadField, value: string) {
    replaceRows(current => current.map(row => {
      if (row.id !== id) return row;
      const inferred = row.inferred?.filter(field => field !== key && (key !== 'provider' || field !== 'model'));
      if (key === 'provider') return {...row, provider: value, model: '', inferred};
      return {...row, [key]: value, inferred};
    }));
  }

  function applySuggestions(suggestions: Suggestion[]) {
    const extracted = suggestions.map(fromSuggestion);
    replaceRows(current => {
      const existing = current.length === 1 && isUntouched(current[0]) ? [] : current;
      return existing.length + extracted.length <= maxWorkloads ? [...existing, ...extracted] : current;
    });
    setReviewNotice('Review the extracted fields, check inferred values, and fill in any blanks before calculating.');
  }

  function fieldLabel(row: Row, field: WorkloadField, label: string) {
    return <span>{label}{row.inferred?.includes(field) && <span className="inferred"> · Inferred</span>}</span>;
  }

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!catalog || submitting) return;
    setSubmitting(true);
    setMessage('Calculating estimates…');
    setIssues([]);
    setEstimate(undefined);

    const workloads = workloadPayload(rows);

    try {
      const response = await fetch('/api/estimate', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({workloads}),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        const data: ValidationResponse = await response.json();
        setIssues(data.issues ?? []);
        setMessage(data.error ?? 'The server could not estimate your workloads.');
        return;
      }
      setEstimate(await response.json());
      setMessage('');
    } catch {
      setMessage('The estimate service is unavailable. Try again in a moment.');
    } finally {
      setSubmitting(false);
    }
  }

  function issueFor(index: number, field: keyof Row) {
    return issues.find(({path}) => path[1] === index && path[2] === field)?.message;
  }

  if (estimate) {
    return (
      <>
        <header><strong>TokenWise</strong></header>
        <main>
          <CostEstimate result={estimate} workloads={workloadPayload(rows)} onEdit={() => {
            setEstimate(undefined);
            requestAnimationFrame(() => document.getElementById('workload-heading')?.focus());
          }} />
        </main>
      </>
    );
  }

  return (
    <>
      <header><strong>TokenWise</strong></header>
      <main>
        <section className="hero">
          <h1>Map your LLM workloads</h1>
          <p>Capture the models you use, how many requests you send, and how much of your traffic could use caching or batch processing.</p>
          <a href="#calculator">Start your workload ↓</a>
        </section>
        <section id="calculator">
          <h2 id="workload-heading" tabIndex={-1}>Workload input</h2>
          <p>Your draft is saved in this browser and restored when you reload.</p>
          <Intake capacity={submitting ? 0 : maxWorkloads - rows.length + Number(rows.length === 1 && isUntouched(rows[0]))}
            onApply={applySuggestions} />
          {reviewNotice && <p role="status">{reviewNotice}</p>}
          {catalog && <p className="field-note">Model catalog checked {catalog.checkedOn}.</p>}
          {!catalog && (
            <p role="status">
              {catalogError ? 'Model catalog unavailable. You can still edit usage details.' : 'Loading model catalog…'}
            </p>
          )}
          {catalogError && (
            <button type="button" className="secondary" onClick={() => {
              setCatalogError(false);
              setCatalogAttempt(attempt => attempt + 1);
            }}>
              Retry catalog
            </button>
          )}
          <form onSubmit={calculate}>
            {rows.map((row, index) => {
              const provider = catalog?.providers.find(item => item.id === row.provider);
              const model = provider?.models.find(item => item.id === row.model);
              return (
                <fieldset key={row.id} disabled={submitting}>
                  <legend>Workload {index + 1}</legend>
                  <div className="grid">
                    <label>
                      {fieldLabel(row, 'provider', 'Current provider')}
                      <select required disabled={!catalog} value={row.provider} onChange={event => update(row.id, 'provider', event.target.value)}>
                        <option value="">Select a provider</option>
                        {!provider && row.provider && <option value={row.provider}>{row.provider}</option>}
                        {catalog?.providers.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                      </select>
                    </label>
                    <label>
                      {fieldLabel(row, 'model', 'Current model')}
                      <select required disabled={!provider} value={row.model} onChange={event => update(row.id, 'model', event.target.value)}
                        aria-invalid={Boolean(issueFor(index, 'model'))}>
                        <option value="">Select a model</option>
                        {row.model && !model && <option value={row.model}>{row.model}{provider ? ' (choose a current model)' : ''}</option>}
                        {provider?.models.map(item => (
                          <option key={item.id} value={item.id}>{item.name} · {item.tier}</option>
                        ))}
                      </select>
                      {issueFor(index, 'model') && <span className="field-error">{issueFor(index, 'model')}</span>}
                    </label>
                    {options.map(([key, label, values]) => (
                      <label key={key}>
                        {fieldLabel(row, key, label)}
                        <select required value={row[key]} onChange={event => update(row.id, key, event.target.value)}>
                          <option value="">Select an option</option>
                          {values.map(value => <option key={value}>{value}</option>)}
                        </select>
                      </label>
                    ))}
                    {numberFields.map(({key, label, min, max, step, hint}) => (
                      <label key={key}>
                        {fieldLabel(row, key, label)}
                        <input type="number" required min={min} max={max} step={step}
                          value={row[key]} onChange={event => update(row.id, key, event.target.value)}
                          aria-invalid={Boolean(issueFor(index, key))} />
                        {hint && <span className="field-note">{hint}</span>}
                      </label>
                    ))}
                  </div>
                  {model && (
                    <p className="field-note">
                      {model.hosting && <>{model.hosting}. </>}
                      <a href={model.source} target="_blank" rel="noreferrer">{model.name} documentation</a>
                    </p>
                  )}
                  <button type="button" className="secondary" disabled={rows.length === 1}
                    onClick={() => replaceRows(current => current.filter(item => item.id !== row.id))}>
                    Remove workload
                  </button>
                </fieldset>
              );
            })}
            <div className="actions">
              <button type="button" className="secondary" disabled={submitting || rows.length >= maxWorkloads}
                onClick={() => replaceRows(current => current.length < maxWorkloads ? [...current, blank()] : current)}>
                + Add workload
              </button>
              <button disabled={!catalog || submitting}>Calculate costs</button>
            </div>
          </form>
          {storageError && <p role="alert">Your browser could not save this draft.</p>}
          <div role="status">
            {message && <p>{message}</p>}
            {issues.length > 0 && (
              <ul>
                {issues.map(({path, message}, index) => (
                  <li key={index}>{typeof path[1] === 'number' ? `Workload ${path[1] + 1} · ` : ''}{message}</li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>
    </>
  );
}

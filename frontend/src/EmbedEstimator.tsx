import {useEffect, useState} from 'react';
import type {FormEvent} from 'react';

type Model = {id: string; provider: string; name: string};
type Totals = {pricedLines: number; currentMonthly: number; optimizedMonthly: number; annualSavings: number};
const currency = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});
const tasks = ['Chat', 'Classification/extraction', 'Summarisation', 'Code generation', 'RAG/Q&A', 'Agentic/multi-step'];

export default function EmbedEstimator() {
  const [models, setModels] = useState<Model[]>([]);
  const [error, setError] = useState('');
  const [totals, setTotals] = useState<Totals>();
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/models', {signal: controller.signal}).then(response => {
      if (!response.ok) throw new Error('Catalog unavailable');
      return response.json();
    }).then(data => setModels(data.models)).catch(() => {
      if (!controller.signal.aborted) setError('The model catalog could not be loaded.');
    });
    return () => controller.abort();
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    const model = models.find(item => item.id === fields.get('model'));
    if (!model) return;
    setTotals(undefined);
    setError('');
    setPending(true);
    try {
      const response = await fetch('/api/estimate', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({workloads: [{
          provider: model.provider, model: model.id, requests: Number(fields.get('requests')), inputTokens: Number(fields.get('inputTokens')),
          outputTokens: Number(fields.get('outputTokens')), task: fields.get('task'), quality: fields.get('quality'), prefix: 0, batch: 0,
        }]}), signal: AbortSignal.timeout(10000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Could not calculate costs.');
      if (!data.totals.pricedLines) throw new Error('This model or token volume has no comparable estimate.');
      setTotals(data.totals);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not calculate costs.');
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="embedded-estimator">
      <h1>LLM cost calculator</h1>
      <form onSubmit={submit} onChange={() => {setTotals(undefined); setError('');}}>
        <fieldset className="field-grid" disabled={pending}>
          <legend>Workload</legend>
          <label>Current model<select name="model" required defaultValue=""><option value="">Choose a model</option>
            {models.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}</select></label>
          <label>Requests per month<input name="requests" type="number" required min="1" max="1000000000" defaultValue="10000" /></label>
          <label>Input tokens per request<input name="inputTokens" type="number" required min="0" max="10000000" defaultValue="1000" /></label>
          <label>Output tokens per request<input name="outputTokens" type="number" required min="0" max="10000000" defaultValue="250" /></label>
          <label>Task<select name="task">{tasks.map(task => <option key={task}>{task}</option>)}</select></label>
          <label>Quality<select name="quality"><option>Must stay frontier</option><option>Good enough is fine</option><option>Cheapest that works</option></select></label>
        </fieldset>
        <button disabled={pending || !models.length}>{pending ? 'Calculating…' : 'Calculate costs'}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {totals && <p role="status">Monthly spend {currency.format(totals.currentMonthly)} → {currency.format(totals.optimizedMonthly)}. Estimated annual savings {currency.format(totals.annualSavings)}.</p>}
      <p><a href="/#calculator" target="_blank" rel="noreferrer">Open the full TokenWise calculator</a></p>
    </main>
  );
}

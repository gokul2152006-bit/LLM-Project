import {useState} from 'react';
import type {FormEvent} from 'react';
import type {Suggestion} from './workloadDraft';

export default function UsageImport({capacity, onImport}: {capacity: number; onImport: (rows: Suggestion[]) => void}) {
  const [provider, setProvider] = useState('OpenAI');
  const [days, setDays] = useState('30');
  const [requests, setRequests] = useState('');
  const [file, setFile] = useState<File>();
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || working) return;
    if (file.size > 1024 * 1024) {
      setMessage('Choose a CSV no larger than 1 MB.');
      return;
    }
    setWorking(true);
    setMessage('');
    try {
      const query = new URLSearchParams({provider, days});
      if (requests) query.set('requests', requests);
      const response = await fetch(`/api/usage/import?${query}`, {
        method: 'POST', headers: {'Content-Type': 'text/csv'}, body: file, signal: AbortSignal.timeout(10000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Could not import this file.');
      if (!data.workloads.length) throw new Error('The export had no exact model matches in the current catalog.');
      if (data.workloads.length > capacity) {
        setMessage('Remove existing rows or import fewer models to stay within the 20-row limit.');
        return;
      }
      onImport(data.workloads.map((row: Omit<Suggestion, 'inferred'>) => ({
        ...row, inferred: ['task', 'quality', 'prefix', 'batch', ...(Number(days) === 30 ? [] : ['requests' as const])],
      })));
      setMessage(`Imported ${data.workloads.length} workload rows.${data.skippedCount
        ? ` Skipped ${data.skippedCount} models outside the catalog: ${data.skipped.join(', ')}.` : ''}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'CSV import failed.');
    } finally {
      setWorking(false);
    }
  }
  return (
    <details className="intake">
      <summary>Import an OpenAI or Anthropic usage CSV</summary>
      <p>Use an export grouped by model. Imports use a 30-day month and keep your existing workload rows.</p>
      <form onSubmit={submit}>
        <fieldset disabled={working} className="field-grid">
          <legend>Usage export</legend>
          <label>Provider<select value={provider} onChange={event => setProvider(event.target.value)}><option>OpenAI</option><option>Anthropic</option></select></label>
          <label>Days covered<input type="number" min="1" max="366" required value={days} onChange={event => setDays(event.target.value)} /></label>
          <label>Requests in a single-model export (optional)<input type="number" min="1" max="1000000000" value={requests} onChange={event => setRequests(event.target.value)} /></label>
          <label>Usage CSV<input type="file" accept=".csv,text/csv" required onChange={event => setFile(event.target.files?.[0])} /></label>
        </fieldset>
        <button disabled={working || capacity === 0}>{working ? 'Importing…' : 'Import usage'}</button>
      </form>
      <p role="status">{message}</p>
    </details>
  );
}

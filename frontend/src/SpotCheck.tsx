import {useState} from 'react';
import type {FormEvent} from 'react';
import type {Workloads} from './ReportLeadForm';

type Answer = {name: string; text?: string; error?: string};

export default function SpotCheck({workload, alternative, lineNumber}: {
  workload: Workloads[number];
  alternative?: string;
  lineNumber: number;
}) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [pending, setPending] = useState(false);
  const [answers, setAnswers] = useState<Answer[]>();
  const [error, setError] = useState('');
  const [enabled, setEnabled] = useState<boolean>();
  async function checkAvailability(open: boolean) {
    if (!open || enabled === true) return;
    try {
      const response = await fetch('/api/spot-check', {signal: AbortSignal.timeout(5000)});
      setEnabled(response.ok && (await response.json()).enabled === true);
    } catch {
      setEnabled(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setAnswers(undefined);
    setError('');
    if (new TextEncoder().encode(prompt.trim()).length > 1200) {
      setError('Use a prompt no longer than 1,200 UTF-8 bytes.');
      return;
    }
    setPending(true);
    try {
      const response = await fetch('/api/spot-check', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({workload, prompt}), signal: AbortSignal.timeout(18000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'The comparison is unavailable.');
      setAnswers([data.current, data.recommended]);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The comparison is unavailable.');
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="intake">
      <button type="button" className="secondary" aria-expanded={open} aria-controls={`spot-check-${lineNumber}`}
        onClick={() => {setOpen(!open); if (alternative) void checkAvailability(!open);}}>Live spot-check</button>
      {open && <div id={`spot-check-${lineNumber}`}>
      {!alternative ? <p>This estimate has no eligible alternative to compare. Edit the workload or choose a different current model.</p> : <>
      <p>Compare your current model with <strong>{alternative}</strong>. The same prompt goes to both providers. Leave out confidential information.</p>
      {enabled === false ? <p role="status">Live comparisons are unavailable until enabled with server provider keys.</p> : <form onSubmit={submit}>
        <label>Comparison prompt<textarea required rows={3} maxLength={1200} disabled={pending}
          value={prompt} onChange={event => setPrompt(event.target.value)} /></label>
        <button disabled={pending || enabled !== true}>{pending ? 'Comparing…' : 'Run spot-check'}</button>
      </form>}
      {error && <p role="alert">{error}</p>}
      {answers && <div className="field-grid" aria-live="polite">
        {answers.map((answer, index) => <div key={answer.name}><h4>{index === 0 ? 'Current' : 'Alternative'} · {answer.name}</h4>
          <p className="spot-answer">{answer.text ?? answer.error}</p></div>)}
      </div>}
      </>}
      </div>}
    </section>
  );
}

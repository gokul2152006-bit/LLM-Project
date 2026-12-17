import {useState} from 'react';
import type {FormEvent} from 'react';
import type {Suggestion} from './workloadDraft';
import {maxDescriptionLength, restoreIntake, saveIntake} from './intakeDraft';
import type {IntakeDraft} from './intakeDraft';

type Props = {
  capacity: number;
  onApply: (suggestions: Suggestion[]) => void;
};

export default function Intake({capacity, onApply}: Props) {
  const [draft, setDraft] = useState(restoreIntake);
  const {description, suggestions} = draft;
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');

  function updateDraft(next: IntakeDraft) {
    saveIntake(next);
    setDraft(next);
  }

  async function extract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !description.trim()) return;
    setPending(true);
    setMessage('Extracting workload details…');
    try {
      const response = await fetch('/api/intake', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({description}),
        signal: AbortSignal.timeout(20000),
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error ?? 'AI intake is unavailable. Use the manual form below.');
        return;
      }
      if (!Array.isArray(data.workloads) || !data.workloads.length) throw new Error('No suggestions');
      updateDraft({description, suggestions: data.workloads});
      setMessage(`Found ${data.workloads.length} ${data.workloads.length === 1 ? 'workload' : 'workloads'}. Add the extracted details to review and edit them below.`);
    } catch {
      setMessage('AI intake is unavailable or took too long. Use the manual form below.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="intake" aria-labelledby="intake-heading">
      <h3 id="intake-heading">Describe your workload</h3>
      <p>Use AI to prefill the form, or enter the details manually below. Your description is sent to Google Gemini when you select Extract details.</p>
      <p className="field-note">Your description and unapplied results are saved for reloads in this tab.</p>
      <form onSubmit={extract}>
        <label>
          Workload description
          <textarea required maxLength={maxDescriptionLength} rows={4} value={description} disabled={pending}
            placeholder="We run a support bot on GPT-4-class models for about 40k chats a month and tag 200k tickets in a nightly job."
            onChange={event => {
              updateDraft({description: event.target.value, suggestions: []});
              setMessage('');
            }} />
        </label>
        <button disabled={pending || !description.trim()}>Extract details</button>
      </form>
      <div role="status">
        {message && <p>{message}</p>}
        {suggestions.length > capacity && <p>Remove a workload or describe fewer workloads to stay within the 20-line limit.</p>}
      </div>
      {suggestions.length > 0 && (
        <button type="button" className="secondary" disabled={pending || suggestions.length > capacity} onClick={() => {
          onApply(suggestions);
          updateDraft({description, suggestions: []});
          setMessage('');
        }}>
          Add to workload form
        </button>
      )}
    </section>
  );
}

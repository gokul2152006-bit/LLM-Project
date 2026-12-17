import {useRef, useState} from 'react';

export type ShareLink = {id: string; reportPath: string; reportUrl: string};

export default function ShareEstimate({link, createLink}: {link?: ShareLink; createLink: () => Promise<ShareLink>}) {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState('');
  const field = useRef<HTMLInputElement>(null);

  async function create() {
    setPending(true);
    setStatus('');
    try {
      await createLink();
      setStatus('Your report link is ready.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not create the report link.');
    } finally {
      setPending(false);
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.reportUrl);
      setStatus('Report link copied.');
    } catch {
      field.current?.focus();
      field.current?.select();
      setStatus('The report link is selected. Copy it from the field.');
    }
  }

  return (
    <section className="estimate-share" aria-labelledby="estimate-share-heading">
      <h2 id="estimate-share-heading">Share your estimate</h2>
      <p>Anyone with the link can see the models, request volumes, and savings. Contact details stay private.</p>
      {link ? (
        <>
          <label htmlFor="estimate-share-url">Public report link</label>
          <div className="estimate-share-controls">
            <input ref={field} id="estimate-share-url" readOnly value={link.reportUrl} />
            <button type="button" onClick={copy}>Copy link</button>
            <a href={link.reportUrl} target="_blank" rel="noreferrer">Open public report</a>
          </div>
        </>
      ) : <button type="button" disabled={pending} onClick={create}>{pending ? 'Creating link…' : 'Create share link'}</button>}
      {status && <p role="status">{status}</p>}
    </section>
  );
}

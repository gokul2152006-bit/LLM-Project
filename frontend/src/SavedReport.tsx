import {useEffect, useState} from 'react';
import CostEstimate from './CostEstimate';
import SiteHeader from './SiteHeader';
import type {Estimate} from './CostEstimate';

export default function SavedReport({id}: {id: string}) {
  const [report, setReport] = useState<Estimate>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/reports/${encodeURIComponent(id)}`, {signal: controller.signal});
        if (!response.ok) {
          setError(response.status === 404 ? 'Report not found.' : 'The report is temporarily unavailable.');
          return;
        }
        const data: Estimate = await response.json();
        if (!controller.signal.aborted) setReport(data);
      } catch {
        if (!controller.signal.aborted) setError('The report is temporarily unavailable.');
      }
    }
    void load();
    return () => controller.abort();
  }, [id]);

  return (
    <>
      <SiteHeader results={Boolean(report)} />
      <main>{report ? <CostEstimate result={report} /> : <p role="status">{error || 'Loading report…'}</p>}</main>
    </>
  );
}

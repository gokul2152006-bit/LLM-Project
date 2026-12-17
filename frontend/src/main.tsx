import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import '@fontsource-variable/inter/wght.css';
import './styles.css';

const SavedReport = React.lazy(() => import('./SavedReport'));
const EmbedEstimator = React.lazy(() => import('./EmbedEstimator'));
const [, reportId] = location.pathname.match(/^\/reports\/([^/]+)\/?$/) ?? [];
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{reportId ? <React.Suspense fallback={<main>Loading report…</main>}><SavedReport id={reportId} /></React.Suspense>
    : /^\/embed\/?$/.test(location.pathname)
      ? <React.Suspense fallback={<main>Loading calculator…</main>}><EmbedEstimator /></React.Suspense>
      : <App />}</React.StrictMode>,
);

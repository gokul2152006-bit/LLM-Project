import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import SavedReport from './SavedReport';
import './styles.css';

const [, reportId] = location.pathname.match(/^\/reports\/([^/]+)\/?$/) ?? [];
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{reportId ? <SavedReport id={reportId} /> : <App />}</React.StrictMode>,
);

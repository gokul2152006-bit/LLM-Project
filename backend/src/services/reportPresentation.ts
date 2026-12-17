import {createRequire} from 'node:module';
import {Resvg} from '@resvg/resvg-js';
import type {Report} from './leads.js';

const require = createRequire(import.meta.url);
const font = require.resolve('@expo-google-fonts/ibm-plex-sans/700Bold/IBMPlexSans_700Bold.ttf');
const usd = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});
const compactUsd = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2,
});
const numbers = new Intl.NumberFormat('en-US');

function escape(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function money(amount: number) {
  return amount > 0 && amount < 0.005 ? '< $0.01' : usd.format(amount);
}

export function publicAppOrigin() {
  const base = process.env.PUBLIC_APP_URL?.trim() || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5174');
  if (!URL.canParse(base)) return null;
  const url = new URL(base);
  if (url.username || url.password) return null;
  if (url.protocol === 'https:' || (url.protocol === 'http:' && process.env.NODE_ENV !== 'production')) return url.origin;
  return null;
}

function describe(report: Report) {
  const {totals, lines} = report;
  const hasPricing = totals.pricedLines > 0;
  const partial = hasPricing && totals.pricedLines < lines.length;
  const coverage = partial ? `Based on ${totals.pricedLines} of ${lines.length} workloads.`
    : `${lines.length} ${lines.length === 1 ? 'workload' : 'workloads'} assessed.`;
  return {
    hasPricing,
    coverage,
    title: hasPricing ? `${money(totals.annualSavings)} in estimated annual savings · TokenWise` : 'LLM workload report · TokenWise',
    description: hasPricing ? `${coverage} Estimated monthly spend drops from ${money(totals.currentMonthly)} to ${money(totals.optimizedMonthly)}.`
      : 'View the models and workloads in this TokenWise estimate. Pricing was unavailable for the selected workloads.',
  };
}

export function renderReportPage(report: Report, id: string, origin: string) {
  const info = describe(report);
  const title = escape(info.title);
  const description = escape(info.description);
  const url = escape(new URL(`/reports/${id}`, origin).href);
  const image = escape(new URL(`/reports/${id}/og.png`, origin).href);
  const {totals} = report;
  const rows = report.lines.map(line => {
    // Older emailed reports were saved before request volumes were added.
    const volume = line.volume ? `${numbers.format(line.volume.requests)} requests/mo · ${numbers.format(line.volume.inputTokens)} input / ${numbers.format(line.volume.outputTokens)} output tokens per request`
      : 'Volume unavailable for this older report.';
    return `<article><h3>${escape(line.current.name)}</h3>
      <p class="muted">${escape(line.current.provider)} · ${escape(line.task)}<br>${escape(volume)}</p>
      ${line.status === 'priced' ? `<dl class="line-numbers">
      <div><dt>Current monthly spend</dt><dd>${escape(money(line.currentMonthly))}</dd></div>
      <div><dt>Optimised monthly spend</dt><dd>${escape(money(line.optimizedMonthly))}</dd></div>
      <div><dt>Monthly savings</dt><dd>${escape(money(line.monthlySavings))}</dd></div></dl>
      <p><strong>${escape(line.recommendation ?? 'Recommended change')}</strong></p>` : ''}
      <p>${escape(line.reason)}</p></article>`;
  }).join('');

  const shares = info.hasPricing ? report.contributions.map(lever =>
    `<div><dt>${escape(lever.label)}</dt><dd>${escape(money(lever.monthlySavings))}</dd></div>`).join('') : '';

  return `<!doctype html>
<html lang="en" prefix="og: https://ogp.me/ns#">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="TokenWise">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${title}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${title}">
<link rel="stylesheet" href="/reports/report.css">
<script src="/reports/share.js" defer></script>
</head>
<body>
<header><div><a href="/"><img src="/tokenwise-logo.png" alt="TokenWise home" width="648" height="216"></a></div></header>
<main>
<section class="hero">
<h1>LLM cost report</h1>
<p>${description}</p>
${info.hasPricing ? `<dl class="totals">
<div><dt>Current monthly spend</dt><dd>${escape(money(totals.currentMonthly))}</dd></div>
<div><dt>Optimised monthly spend</dt><dd>${escape(money(totals.optimizedMonthly))}</dd></div>
<div><dt>Projected annual savings</dt><dd>${escape(money(totals.annualSavings))}</dd></div></dl>` : ''}
<a class="cta" href="/#calculator">Estimate my workload</a>
</section>
<section aria-labelledby="workloads"><h2 id="workloads">Workloads</h2>${rows}</section>
${info.hasPricing ? `<section aria-labelledby="savings"><h2 id="savings">Monthly savings by lever</h2><dl class="lever-list">${shares}</dl></section>` : ''}
<section class="share" aria-labelledby="share"><h2 id="share">Share this report</h2>
<label for="report-link">Public report link</label>
<div><input id="report-link" value="${url}" readonly>
<button id="copy-report" type="button" hidden>Copy link</button></div>
<p role="status" id="copy-status">Anyone with the link can view the report.</p>
</section>
<footer>USD estimates · Pricing checked ${escape(report.checkedOn)}</footer>
</main></body></html>`;
}

export function renderReportCard(report: Report): Buffer {
  const info = describe(report);
  const {totals} = report;
  const annual = totals.annualSavings;
  const amount = amountForCard(annual);
  const headline = info.hasPricing ? amount : 'LLM cost report';
  const label = info.hasPricing ? 'Estimated annual savings' : 'Workload models and usage';
  const bottom = info.hasPricing
    ? `${amountForCard(totals.currentMonthly)} current  →  ${amountForCard(totals.optimizedMonthly)} optimised per month`
    : 'Published pricing is unavailable for these workloads.';
  const size = headline.length > 10 ? 82 : 112;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#f8f7f3"/>
    <rect x="48" y="45" width="1104" height="540" rx="14" fill="#ffffff" stroke="#d6d3d1" stroke-width="2"/>
    <rect x="82" y="104" width="12" height="34" rx="6" fill="#65303c"/>
    <g font-family="IBM Plex Sans" font-weight="700">
      <text x="110" y="132" font-size="34" fill="#24211e">TokenWise</text>
      <text x="90" y="265" font-size="35" fill="#44403c">${escape(label)}</text>
      <text x="83" y="395" font-size="${size}" fill="#65303c">${escape(headline)}</text>
      <path d="M90 444H1095" stroke="#d6d3d1" stroke-width="2"/>
      <text x="90" y="492" font-size="28" fill="#24211e">${escape(bottom)}</text>
      <text x="90" y="543" font-size="23" fill="#57534e">${escape(info.coverage)}</text>
    </g></svg>`;
  return new Resvg(svg, {font: {fontFiles: [font], loadSystemFonts: false, defaultFontFamily: 'IBM Plex Sans'}}).render().asPng();
}

function amountForCard(amount: number) {
  return Math.abs(amount) >= 1000000 ? compactUsd.format(amount) : money(amount);
}

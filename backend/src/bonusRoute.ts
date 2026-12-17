import express, {Router} from 'express';
import {z} from 'zod';
import {importUsage} from './services/usageCsv.js';
import {compareModels, comparisonAvailable, spotCheckInput} from './services/spotCheck.js';
import {leadCollection} from './services/leads.js';

const csvOptions = z.object({
  provider: z.enum(['OpenAI', 'Anthropic']),
  days: z.coerce.number().int().min(1).max(366),
  requests: z.coerce.number().int().min(1).max(1e9).optional(),
}).strict();

export function createBonusRouter() {
  const router = Router();
  router.post('/usage/import', express.text({type: 'text/csv', limit: '1mb'}), (req, res) => {
    res.set('Cache-Control', 'no-store');
    const options = csvOptions.safeParse(req.query);
    if (!options.success || typeof req.body !== 'string') {
      res.status(400).json({error: 'Choose a provider, enter the number of days, and upload a CSV file.'});
      return;
    }
    try {
      const {provider, days, requests} = options.data;
      res.json(importUsage(req.body, provider, days, requests));
    } catch (error) {
      res.status(400).json({error: error instanceof Error ? error.message : 'Could not import the usage file.'});
    }
  });
  router.get('/spot-check', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({enabled: comparisonAvailable()});
  });
  router.post('/spot-check', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const input = spotCheckInput.safeParse(req.body);
    if (!input.success || !req.ip) {
      res.status(400).json({error: 'Choose a valid workload and enter a prompt of up to 1,200 UTF-8 bytes.'});
      return;
    }
    try {
      const result = await compareModels(input.data, req.ip);
      res.status(result.status).json(result.body);
    } catch {
      res.status(503).json({error: 'The comparison service is unavailable. Try again later.'});
    }
  });
  return router;
}

function alertPage(title: string, message: string, confirm = false) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · TokenWise</title><link rel="stylesheet" href="/reports/report.css"></head>
<body><header><div><a href="/"><img src="/tokenwise-logo.png" alt="TokenWise home" width="648" height="216"></a></div></header><main class="standalone"><section>
<h1>${title}</h1><p>${message}</p>
${confirm ? '<form method="post"><button>Stop these alerts</button></form>' : '<a href="/">Open TokenWise</a>'}
</section></main></body></html>`;
}

export function createPriceUnsubscribeRouter() {
  const router = Router();
  router.get('/price-alerts/unsubscribe/:token', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!z.string().uuid().safeParse(req.params.token).success) {
      res.status(404).type('text').send('That alert link was not found.');
      return;
    }
    res.type('html').send(alertPage('Stop price alerts', 'This stops alerts for the workload linked in your email.', true));
  });
  router.post('/price-alerts/unsubscribe/:token', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const token = z.string().uuid().safeParse(req.params.token);
    if (!token.success) {
      res.status(404).type('text').send('That alert link was not found.');
      return;
    }
    try {
      const result = await leadCollection().updateOne({'priceWatch.token': token.data},
        {$set: {'priceWatch.active': false}, $unset: {'priceWatch.pending': '', 'priceWatch.nextAttempt': ''}},
        {writeConcern: {w: 'majority'}, maxTimeMS: 3000});
      res.status(result.matchedCount ? 200 : 404).type('html').send(result.matchedCount
        ? alertPage('Price alerts stopped', 'You will no longer receive price alerts for this workload.')
        : alertPage('Alert link unavailable', 'That alert link was not found.'));
    } catch {
      res.status(503).type('text').send('Could not stop these alerts right now. Please try again.');
    }
  });
  return router;
}

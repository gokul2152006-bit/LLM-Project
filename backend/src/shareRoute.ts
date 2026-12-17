import {fileURLToPath} from 'node:url';
import {Router} from 'express';
import {z} from 'zod';
import {estimate} from './services/costEngine.js';
import {readReport} from './services/leads.js';
import {reservePublicReport, savePublicReport} from './services/publicReports.js';
import {publicAppOrigin, renderReportCard, renderReportPage} from './services/reportPresentation.js';
import {workloadSubmissionSchema} from './validators/workload.js';

export function createShareRouter(deps = {reservePublicReport, savePublicReport, readReport}) {
  const router = Router();
  router.post('/api/reports', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const input = workloadSubmissionSchema.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({error: 'Check the workload details before sharing a report.'});
      return;
    }
    const origin = publicAppOrigin();
    if (!origin) {
      res.status(503).json({error: 'The public report URL is not configured.'});
      return;
    }
    try {
      if (!req.ip) throw new Error('Client IP unavailable');
      const quota = await deps.reservePublicReport(req.ip);
      if (!quota.allowed) {
        res.set('Retry-After', String(quota.retryAfter)).status(429).json({error: 'Too many reports created. Try again later.'});
        return;
      }
      const workloads = input.data.workloads;
      const id = await deps.savePublicReport(workloads, {...estimate(workloads), followUp: {kind: 'none'}});
      const reportPath = `/reports/${id}`;
      res.status(201).json({id, reportPath, reportUrl: new URL(reportPath, origin).href});
    } catch {
      res.status(503).json({error: 'Could not create the report link. Please try again.'});
    }
  });

  router.get('/reports/report.css', (_req, res) => {
    res.sendFile(fileURLToPath(new URL('../public/report.css', import.meta.url)));
  });
  router.get('/reports/share.js', (_req, res) => {
    res.sendFile(fileURLToPath(new URL('../public/share.js', import.meta.url)));
  });

  router.get(['/reports/:id/og.png', '/reports/:id'], async (req, res) => {
    const id = z.string().uuid().safeParse(req.params.id);
    if (!id.success) {
      res.status(404).type('text').send('Report not found.');
      return;
    }
    try {
      const report = await deps.readReport(id.data.toLowerCase());
      if (!report) {
        res.status(404).type('text').send('Report not found.');
        return;
      }
      const origin = publicAppOrigin();
      if (!origin) {
        res.status(503).type('text').send('The public report URL is not configured.');
        return;
      }
      if (req.path.endsWith('/og.png')) {
        res.set('Cache-Control', 'public, max-age=3600').type('png').send(renderReportCard(report));
        return;
      }
      res.set('Cache-Control', 'public, max-age=300').type('html').send(renderReportPage(report, id.data.toLowerCase(), origin));
    } catch {
      res.status(503).type('text').send('The report is temporarily unavailable.');
    }
  });
  return router;
}

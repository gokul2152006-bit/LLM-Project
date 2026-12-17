import {Router} from 'express';
import {z} from 'zod';
import {estimate} from './services/costEngine.js';
import {leadInput, markReportEmailAccepted, readReport, reserveLead, storeLead} from './services/leads.js';
import {sendReportEmail} from './services/reportEmail.js';
import type {EmailStatus} from './services/reportEmail.js';
import {matchesPublicReport} from './services/publicReports.js';

export function createLeadRouter(
  deps = {reserveLead, storeLead, markReportEmailAccepted, readReport, sendReportEmail},
  matches = matchesPublicReport,
) {
  const router = Router();
  router.post('/leads', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const input = leadInput.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({error: 'Check the email address, optional contact fields, and workload details.'});
      return;
    }
    try {
      if (!req.ip) throw new Error('Client IP unavailable');
      const quota = await deps.reserveLead(req.ip);
      if (!quota.allowed) {
        res.set('Retry-After', String(quota.retryAfter)).status(429).json({error: 'Too many submissions. Try again after the current 15-minute window.'});
        return;
      }
      const result = estimate(input.data.workloads);
      if (result.totals.pricedLines === 0) {
        res.status(400).json({error: 'At least one workload needs a price before you can save the report.'});
        return;
      }
      if (input.data.kind !== 'report' && result.followUp.kind !== input.data.kind) {
        res.status(400).json({error: 'This follow-up is unavailable for the current estimate. Recalculate your costs and try again.'});
        return;
      }
      if (input.data.sharedReportId && !await matches(input.data.sharedReportId, input.data.workloads)) {
        res.status(400).json({error: 'The shared report does not match these workloads.'});
        return;
      }
      const saved = await deps.storeLead(input.data, {...result, followUp: {kind: 'none'}});
      if (!saved) {
        res.status(409).json({error: 'This submission was already used with different details.'});
        return;
      }
      let emailStatus: EmailStatus = saved.emailAcceptedAt ? 'accepted' : 'failed';
      // Resend holds its idempotency key for 24 hours. Keep retries within that window.
      if (!saved.emailAcceptedAt && Date.now() - saved.createdAt.getTime() < 23 * 60 * 60 * 1000) {
        emailStatus = saved.sharedReportId
          ? await deps.sendReportEmail(saved.email, saved.sharedReportId, fetch, saved.reportId)
          : await deps.sendReportEmail(saved.email, saved.reportId);
        if (emailStatus === 'accepted') await deps.markReportEmailAccepted(saved._id).catch(() => undefined);
      }
      res.json({saved: true, reportPath: `/reports/${saved.sharedReportId ?? saved.reportId}`, emailStatus,
        ...((input.data.priceAlerts || input.data.kind === 'price-drop') ? {priceAlertsSubscribed: saved.priceWatch?.active === true} : {}),
      });
    } catch {
      res.status(503).json({error: 'Could not save this report right now. Please try again.'});
    }
  });
  router.get('/reports/:id', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const id = z.string().uuid().safeParse(req.params.id);
    if (!id.success) {
      res.status(404).json({error: 'Report not found.'});
      return;
    }
    try {
      const report = await deps.readReport(id.data);
      if (!report) {
        res.status(404).json({error: 'Report not found.'});
        return;
      }
      res.json(report);
    } catch {
      res.status(503).json({error: 'Could not load this report right now. Please try again.'});
    }
  });
  return router;
}

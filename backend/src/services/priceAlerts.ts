import {randomUUID} from 'node:crypto';
import mongoose from 'mongoose';
import {estimate} from './costEngine.js';
import {leadCollection} from './leads.js';
import type {Lead} from './leads.js';
import {priceRevision, savingsCents} from './priceWatch.js';
import {savePriceAlertReport} from './publicReports.js';
import {sendTokenWiseEmail} from './reportEmail.js';

const interval = 60 * 60 * 1000;
const format = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});
const options = {writeConcern: {w: 'majority' as const}, maxTimeMS: 3000};

async function processWatch(lead: Lead) {
  const watch = lead.priceWatch;
  if (!watch) return;
  const leads = leadCollection();
  const filter = {_id: lead._id, 'priceWatch.active': true, 'priceWatch.revision': watch.revision};
  const result = estimate(watch.workloads);
  const next = savingsCents(result.totals.monthlySavings);
  const complete = result.totals.pricedLines === result.lines.length;
  if (!complete || next === watch.monthlyCents) {
    await leads.updateOne(filter, {$set: {'priceWatch.revision': priceRevision}, $unset: {'priceWatch.pending': '', 'priceWatch.nextAttempt': ''}}, options);
    return;
  }
  const pending = watch.pending?.revision === priceRevision
    ? watch.pending : {revision: priceRevision, reportId: randomUUID(), startedAt: new Date()};
  if (Date.now() - pending.startedAt.getTime() > 23 * interval) {
    await leads.updateOne(filter, {$set: {'priceWatch.revision': priceRevision}, $unset: {'priceWatch.pending': '', 'priceWatch.nextAttempt': ''}}, options);
    return;
  }
  const claimed = await leads.updateOne(filter, {$set: {
    'priceWatch.pending': pending,
    'priceWatch.nextAttempt': new Date(Date.now() + interval),
  }}, options);
  if (!claimed.matchedCount) return;
  await savePriceAlertReport(pending.reportId, watch.workloads, {...result, followUp: {kind: 'none'}});
  const email = await sendTokenWiseEmail(lead.email, 'Your TokenWise savings estimate changed',
    `tokenwise-price/${pending.reportId}`, origin => [
      `The updated pricing catalog changed your estimated monthly savings from ${format.format(watch.monthlyCents / 100)} to ${format.format(next / 100)}.`,
      `Updated report: ${new URL(`/reports/${pending.reportId}`, origin).href}`,
      `Stop alerts for this workload: ${new URL(`/price-alerts/unsubscribe/${watch.token}`, origin).href}`,
    ].join('\n\n'));
  if (email === 'accepted') {
    await leads.updateOne(filter, {$set: {'priceWatch.revision': priceRevision, 'priceWatch.monthlyCents': next},
      $unset: {'priceWatch.pending': '', 'priceWatch.nextAttempt': ''}}, options);
  }
}

export function startPriceAlerts() {
  if (process.env.PRICE_ALERTS_ENABLED !== 'true') return;
  let running = false;
  async function scan() {
    if (running || process.env.EMAIL_ENABLED !== 'true' || !process.env.EMAIL_FROM?.trim() || !process.env.RESEND_API_KEY?.trim()
      || !process.env.PUBLIC_APP_URL?.trim() || mongoose.connection.readyState !== 1) return;
    const db = mongoose.connection.db;
    if (!db) return;
    running = true;
    const locks = db.collection<{_id: string; owner?: string; expiresAt: Date}>('tokenwise_job_locks');
    const owner = randomUUID();
    const id = 'price-alerts';
    try {
      await locks.updateOne({_id: id}, {$setOnInsert: {expiresAt: new Date(0)}}, {...options, upsert: true});
      const lease = await locks.updateOne({_id: id, expiresAt: {$lte: new Date()}},
        {$set: {owner, expiresAt: new Date(Date.now() + 5 * 60_000)}}, options);
      if (!lease.modifiedCount) return;
      const due = await leadCollection().find({
        'priceWatch.active': true, 'priceWatch.revision': {$ne: priceRevision},
        $or: [{'priceWatch.nextAttempt': {$exists: false}}, {'priceWatch.nextAttempt': {$lte: new Date()}}],
      }).sort({_id: 1}).limit(10).toArray();
      for (const lead of due) {
        try { await processWatch(lead); }
        catch { console.warn('A price alert could not be processed.'); }
      }
    } catch {
      console.warn('The price alert worker could not complete its scan.');
    } finally {
      await locks.updateOne({_id: id, owner}, {$set: {expiresAt: new Date(0)}, $unset: {owner: ''}}, options).catch(() => undefined);
      running = false;
    }
  }
  void scan();
  setInterval(() => void scan(), interval).unref();
}

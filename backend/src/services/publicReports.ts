import {createHash, randomUUID} from 'node:crypto';
import mongoose from 'mongoose';
import {incrementQuota} from './intakeQuota.js';
import type {LeadInput, Report} from './leads.js';

type Workloads = LeadInput['workloads'];
type PublicReportRecord = {_id: string; workloadKey: string; report: Report; createdAt: Date};

function publicReports() {
  const {db, readyState} = mongoose.connection;
  if (!db || readyState !== 1) throw new Error('Report storage unavailable');
  return db.collection<PublicReportRecord>('tokenwise_public_reports');
}

function fingerprint(workloads: Workloads) {
  return createHash('sha256').update(JSON.stringify(workloads)).digest('hex');
}

export async function reservePublicReport(ip: string) {
  const span = 15 * 60 * 1000;
  const now = Date.now();
  const window = Math.floor(now / span);
  const ipKey = createHash('sha256').update(ip).digest('hex');
  const allowed = await incrementQuota(`report:${window}:${ipKey}`, new Date((window + 2) * span), 1, 20);
  return {allowed, retryAfter: Math.max(1, Math.ceil(((window + 1) * span - now) / 1000))};
}

export async function savePublicReport(workloads: Workloads, report: Report) {
  const id = randomUUID();
  await publicReports().insertOne({
    _id: id, workloadKey: fingerprint(workloads), report, createdAt: new Date(),
  }, {writeConcern: {w: 'majority'}});
  return id;
}

export async function savePriceAlertReport(id: string, workloads: Workloads, report: Report) {
  await publicReports().updateOne({_id: id}, {$setOnInsert: {
    workloadKey: fingerprint(workloads), report, createdAt: new Date(),
  }}, {upsert: true, writeConcern: {w: 'majority'}});
}

export async function findPublicReport(id: string) {
  const record = await publicReports().findOne({_id: id}, {projection: {_id: 0, report: 1}, maxTimeMS: 3000});
  return record?.report ?? null;
}

export async function matchesPublicReport(id: string, workloads: Workloads) {
  return Boolean(await publicReports().findOne({_id: id, workloadKey: fingerprint(workloads)}, {
    projection: {_id: 1}, maxTimeMS: 3000,
  }));
}

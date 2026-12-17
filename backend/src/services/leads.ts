import {createHash, createHmac, randomUUID} from 'node:crypto';
import mongoose from 'mongoose';
import {z} from 'zod';
import {workloadsSchema} from '../validators/workload.js';
import {estimate} from './costEngine.js';
import {incrementQuota} from './intakeQuota.js';
import {findPublicReport} from './publicReports.js';
import type {Interest} from './resultsInterest.js';
import {initialPriceWatch} from './priceWatch.js';
import type {PriceWatch} from './priceWatch.js';

export const leadInput = z.object({
  submissionId: z.string().uuid().transform(id => id.toLowerCase()),
  kind: z.enum(['report', 'meterline-call', 'price-drop']),
  email: z.string().trim().min(3).max(254).email().transform(email => email.toLowerCase()),
  company: z.string().trim().min(1).max(100).optional(),
  role: z.string().trim().min(1).max(100).optional(),
  spendBand: z.enum(['under-100', '100-999', '1000-9999', '10000-plus']).optional(),
  sharedReportId: z.string().uuid().transform(id => id.toLowerCase()).optional(),
  priceAlerts: z.boolean().optional(),
  workloads: workloadsSchema,
}).strict();

export type LeadInput = z.infer<typeof leadInput>;
export type Report = Omit<ReturnType<typeof estimate>, 'followUp'> & {followUp: {kind: 'none'}};
export type Lead = Omit<LeadInput, 'submissionId' | 'workloads'> & {
  _id: string;
  reportId: string;
  fingerprint: string;
  report: Report;
  createdAt: Date;
  emailAcceptedAt?: Date;
  priceWatch?: PriceWatch;
};

const indexes = new WeakMap<object, Promise<unknown>>();
const leadWindowMs = 15 * 60 * 1000;

function collection() {
  const {db, readyState} = mongoose.connection;
  if (!db || readyState !== 1) throw new Error('Lead storage unavailable');
  return {db, leads: db.collection<Lead>('tokenwise_leads')};
}

export function leadCollection() {
  return collection().leads;
}

export async function reserveLead(ip: string) {
  const now = Date.now();
  const window = Math.floor(now / leadWindowMs);
  const secret = process.env.RATE_LIMIT_SECRET?.trim();
  const ipKey = (secret ? createHmac('sha256', secret) : createHash('sha256')).update(ip).digest('hex');
  const allowed = await incrementQuota(`lead:${window}:${ipKey}`, new Date((window + 2) * leadWindowMs), 1, 5);
  return {allowed, retryAfter: Math.max(1, Math.ceil(((window + 1) * leadWindowMs - now) / 1000))};
}

export async function storeLead(input: LeadInput, report: Report) {
  const {db, leads} = collection();
  let index = indexes.get(db);
  if (!index) {
    index = leads.createIndex({reportId: 1}, {unique: true}).catch(error => {
      indexes.delete(db);
      throw error;
    });
    indexes.set(db, index);
  }
  await index;
  const {submissionId, workloads, ...contact} = input;
  const fingerprint = createHash('sha256').update(JSON.stringify({contact, workloads})).digest('hex');
  const lead: Lead = {
    ...contact, _id: submissionId, reportId: randomUUID(), fingerprint, report, createdAt: new Date(),
    priceWatch: initialPriceWatch(input, report),
  };
  try {
    await leads.updateOne({_id: submissionId}, {$setOnInsert: lead}, {upsert: true, writeConcern: {w: 'majority'}, maxTimeMS: 3000});
  } catch (error) {
    if (!(error instanceof mongoose.mongo.MongoServerError && error.code === 11000)) throw error;
  }
  const saved = await leads.findOne({_id: submissionId}, {projection: {report: 0}, maxTimeMS: 3000});
  if (!saved) throw new Error('Could not read saved lead');
  return saved.fingerprint === fingerprint ? saved : null;
}

export async function markReportEmailAccepted(submissionId: string) {
  await collection().leads.updateOne({_id: submissionId}, {$set: {emailAcceptedAt: new Date()}},
    {writeConcern: {w: 'majority'}, maxTimeMS: 3000});
}

export async function readReport(reportId: string) {
  const shared = await findPublicReport(reportId);
  if (shared) return shared;
  const saved = await collection().leads.findOne({reportId}, {projection: {_id: 0, report: 1}, maxTimeMS: 3000});
  return saved?.report ?? null;
}

export async function saveLegacyResultInterest(interest: Interest, ip: string) {
  const quota = await reserveLead(ip);
  if (!quota.allowed) return quota.retryAfter;
  const {db} = collection();
  const id = createHash('sha256').update(JSON.stringify(interest)).digest('hex');
  await db.collection<Interest & {_id: string; createdAt: Date}>('tokenwise_result_interest').updateOne(
    {_id: id}, {$setOnInsert: {...interest, createdAt: new Date()}},
    {upsert: true, writeConcern: {w: 'majority'}, maxTimeMS: 3000},
  );
  return 0;
}

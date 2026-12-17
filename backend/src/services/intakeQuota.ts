import {createHash} from 'node:crypto';
import mongoose from 'mongoose';

const dailyLimitCents = 500;
export const intakeWindowMs = 60000;
export const dayMs = 86400000;
type Counter = {_id: string; used: number; expiresAt: Date};
const indexes = new WeakMap<object, Promise<unknown>>();

export async function incrementQuota(id: string, expiresAt: Date, amount: number, max: number) {
  const {db, readyState} = mongoose.connection;
  if (!db || readyState !== 1) throw new Error('Intake quota unavailable');
  const counters = db.collection<Counter>('intake_quotas');
  let index = indexes.get(db);
  if (!index) {
    index = counters.createIndex({expiresAt: 1}, {expireAfterSeconds: 0}).catch(error => {
      indexes.delete(db);
      throw error;
    });
    indexes.set(db, index);
  }
  await index;

  const options = {writeConcern: {w: 'majority' as const}, maxTimeMS: 2000};
  try {
    await counters.updateOne({_id: id}, {$setOnInsert: {used: 0, expiresAt}}, {...options, upsert: true});
  } catch (error) {
    if (!(error instanceof mongoose.mongo.MongoServerError && error.code === 11000)) throw error;
  }
  const result = await counters.updateOne({_id: id, used: {$lte: max - amount}}, {$inc: {used: amount}}, options);
  return result.modifiedCount === 1;
}

export async function reserveDailyAi(reservationCents: number) {
  if (!Number.isSafeInteger(reservationCents) || reservationCents <= 0) throw new Error('Invalid intake reservation');
  const day = Math.floor(Date.now() / dayMs);
  return incrementQuota(`day:${day}`, new Date((day + 2) * dayMs), reservationCents, dailyLimitCents);
}

export async function reserveIntake(ip: string, now: number, estimateCents: () => Promise<number>): Promise<'allowed' | 'ip' | 'budget'> {
  const window = Math.floor(now / intakeWindowMs);
  const ipKey = createHash('sha256').update(ip).digest('hex');
  if (!await incrementQuota(`ip-minute:${window}:${ipKey}`, new Date((window + 2) * intakeWindowMs), 1, 4)) return 'ip';
  return await reserveDailyAi(await estimateCents()) ? 'allowed' : 'budget';
}

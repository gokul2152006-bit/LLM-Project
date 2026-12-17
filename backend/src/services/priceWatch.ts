import {createHash, randomUUID} from 'node:crypto';
import {costProfiles} from './costCatalog.js';
import type {LeadInput, Report} from './leads.js';

export const priceRevision = createHash('sha256').update(JSON.stringify(costProfiles)).digest('hex');
export const savingsCents = (amount: number) => Math.round(amount * 100);

export type PriceWatch = {
  token: string;
  workloads: LeadInput['workloads'];
  revision: string;
  monthlyCents: number;
  active: boolean;
  nextAttempt?: Date;
  pending?: {revision: string; reportId: string; startedAt: Date};
};

export function initialPriceWatch(input: LeadInput, report: Report): PriceWatch | undefined {
  if ((input.kind !== 'price-drop' && !input.priceAlerts) || report.totals.pricedLines !== report.lines.length) return;
  return {
    token: randomUUID(), workloads: input.workloads, revision: priceRevision,
    monthlyCents: savingsCents(report.totals.monthlySavings), active: true,
  };
}

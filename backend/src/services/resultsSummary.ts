export const leverLabels = {
  downgrade: 'Model downgrade',
  caching: 'Prompt caching',
  batch: 'Batch pricing',
  routing: 'Routing',
  committed: 'Committed capacity',
};

export type SavingsLevers = Record<keyof typeof leverLabels, number>;

export function summarizeResults(levers: SavingsLevers, monthlySavings: number, complete: boolean, bookingUrl?: string) {
  const alreadyEfficient = levers.downgrade + levers.caching + levers.batch + levers.routing < 0.005;
  const contributions = (Object.keys(leverLabels) as (keyof SavingsLevers)[])
    .map(id => ({id, label: leverLabels[id], monthlySavings: levers[id]}));
  if (!complete) return {contributions, followUp: {kind: 'none' as const}};
  if (monthlySavings > 1000) {
    const url = bookingUrl && URL.canParse(bookingUrl) ? new URL(bookingUrl) : undefined;
    return {contributions, followUp: {kind: 'meterline-call' as const, bookingUrl: url?.protocol === 'https:' ? url.href : undefined}};
  }
  if (monthlySavings < 50 || alreadyEfficient) {
    return {contributions, followUp: {kind: 'price-drop' as const, alreadyEfficient}};
  }
  return {contributions, followUp: {kind: 'none' as const}};
}

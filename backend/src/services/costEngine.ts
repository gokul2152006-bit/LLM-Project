import type {z} from 'zod';
import type {workloadSchema} from '../validators/workload.js';
import {catalog} from './catalog.js';
import {baseline} from './baseline.js';
import {costProfiles} from './costCatalog.js';
import type {CostProfile} from './costCatalog.js';
import {qualityRequirements, tasks, taskTiers, tierNames, tierTradeoffs} from './modelQuality.js';
import {summarizeResults} from './resultsSummary.js';

type Workload = z.infer<typeof workloadSchema>;
type Model = typeof catalog.models[number];
type Choice = {model: Model; profile: CostProfile; list: number; taskTier: number};

const commitment = 0.2;
const hitShare = 0.8;
const routingShares = [25, 40, 30, 15, 20, 10];
const order = [
  'Compare keeping the current model, switching models, and splitting traffic. Each request uses one model.',
  'Compare batch against synchronous processing for the eligible share, using the best cache-adjusted cost of each option.',
  'Attribute batch savings to the difference between the two uncached rates. Count caching only on the selected traffic and billing tier. The estimate assumes 80% prefix hits and prices the remaining 20% at the write or miss rate.',
  'Estimate the additional Meterline discount at 20% of the remaining standard list-priced tokens.',
];

function withinLimits(workload: Workload, profile: CostProfile) {
  return workload.inputTokens + workload.outputTokens <= profile.context && workload.outputTokens <= profile.outputLimit;
}

function bands(workload: Workload, profile: CostProfile) {
  return profile.long && workload.inputTokens > profile.long.over ? profile.long : profile;
}

function priceTraffic(workload: Workload, profile: CostProfile, requests: number) {
  const {inputTokens, outputTokens} = workload;
  const {standard, batch} = bands(workload, profile);
  const step = profile.cacheStep ?? 1;
  const prefix = Math.floor(inputTokens * workload.prefix / 100 / step) * step;

  function quote(rate: typeof standard, volume: number) {
    const read = rate.read;
    const write = rate.write ?? rate.input;
    const blended = read === undefined ? rate.input : hitShare * read + (1 - hitShare) * write;
    const cached = volume >= 2 && prefix >= (profile.cacheMin ?? Infinity) && blended < rate.input ? prefix : 0;
    const uncachedCost = baseline(volume, inputTokens - cached, outputTokens, rate.input, rate.output);
    return {
      cost: uncachedCost + baseline(volume, cached, 0, blended, 0),
      // A cache miss at ordinary input price still qualifies for the list-price discount.
      listCharge: uncachedCost + (write === rate.input ? baseline(volume * (1 - hitShare), cached, 0, write, 0) : 0),
    };
  }

  const batchRequests = requests * workload.batch / 100;
  const allOnline = quote(standard, requests);
  const split = batch && batchRequests > 0 ? {
    rates: batch, batch: quote(batch, batchRequests), online: quote(standard, requests - batchRequests),
  } : undefined;
  const selected = split && split.batch.cost + split.online.cost < allOnline.cost ? split : undefined;
  const delayed = selected ? batchRequests : 0;
  const regular = requests - delayed;
  const online = selected?.online ?? allOnline;
  const onlineList = baseline(regular, inputTokens, outputTokens, standard.input, standard.output);
  const delayedList = baseline(delayed, inputTokens, outputTokens, standard.input, standard.output);
  const actualBatch = selected?.batch.cost ?? 0;
  const uncachedBatch = selected ? baseline(delayed, inputTokens, outputTokens, selected.rates.input, selected.rates.output) : 0;
  return {
    caching: Math.max(0, onlineList - online.cost + uncachedBatch - actualBatch),
    batch: delayedList - uncachedBatch,
    beforeCommitment: online.cost + actualBatch,
    committedBase: online.listCharge,
  };
}

function optionDetails(workload: Workload, choice: Choice) {
  const {model, profile, list, taskTier} = choice;
  const {standard} = bands(workload, profile);
  return {
    name: model.name, provider: model.provider, model: model.id, tier: tierNames[taskTier], list,
    inputPrice: standard.input, outputPrice: standard.output, source: profile.source, tradeoff: tierTradeoffs[taskTier],
  };
}

function estimateLine(workload: Workload, index: number) {
  const taskIndex = tasks.indexOf(workload.task);
  const minimum = 3 - qualityRequirements.indexOf(workload.quality);
  const selected = catalog.models.find(model => model.provider === workload.provider && model.id === workload.model);
  if (!selected) throw new Error('Workload model must be validated before pricing');
  const current = {id: selected.id, name: selected.name, provider: selected.provider, source: costProfiles[selected.id]?.source ?? selected.source};
  const choices = catalog.models.flatMap(model => {
    const profile = costProfiles[model.id];
    if (!profile || !withinLimits(workload, profile)) return [];
    const {standard} = bands(workload, profile);
    return [{model, profile, taskTier: taskTiers[model.id]?.[taskIndex] ?? 0,
      list: baseline(workload.requests, workload.inputTokens, workload.outputTokens, standard.input, standard.output)}];
  });
  const existing = choices.find(choice => choice.model === selected);
  const eligible = choices.filter(choice => choice.taskTier >= minimum).sort((a, b) => a.list - b.list);
  const options = eligible.slice(0, 3).map(choice => optionDetails(workload, choice));
  const base = {
    line: index + 1, current, task: workload.task, options,
    volume: {requests: workload.requests, inputTokens: workload.inputTokens, outputTokens: workload.outputTokens},
  };
  if (!existing) {
    const reason = costProfiles[selected.id]
      ? 'The entered token counts exceed the published model limits.'
      : 'This model is billed by dedicated deployment. The host does not publish a per-token rate for it.';
    return {...base, status: 'unpriced' as const, reason};
  }

  const keep = priceTraffic(workload, existing.profile, workload.requests);
  const share = routingShares[taskIndex];
  const routedRequests = Math.floor(workload.requests * share / 100);
  const actualShare = routedRequests * 100 / workload.requests;
  const replacements = eligible.filter(choice => choice !== existing && choice.list <= existing.list);
  const smallModels = replacements.filter(choice => choice.model.tier === 'Smallest' && choice.list < existing.list);
  const scenarios = [
    {kind: 'keep' as const, choice: existing, subtotal: keep.beforeCommitment, caching: keep.caching, batch: keep.batch, committedBase: keep.committedBase},
    ...replacements.map(choice => {
      const costs = priceTraffic(workload, choice.profile, workload.requests);
      return {kind: 'switch' as const, choice, subtotal: costs.beforeCommitment, caching: costs.caching, batch: costs.batch, committedBase: costs.committedBase};
    }),
    ...smallModels.filter(() => routedRequests > 0 && minimum < 3 && existing.taskTier >= minimum).map(choice => {
      const stay = priceTraffic(workload, existing.profile, workload.requests - routedRequests);
      const move = priceTraffic(workload, choice.profile, routedRequests);
      return {
        kind: 'route' as const, choice, subtotal: stay.beforeCommitment + move.beforeCommitment,
        caching: stay.caching + move.caching, batch: stay.batch + move.batch, committedBase: stay.committedBase + move.committedBase,
      };
    }),
  ];
  const best = scenarios.reduce((currentBest, scenario) => scenario.subtotal < currentBest.subtotal - 1e-10 ? scenario : currentBest);
  const committed = commitment * best.committedBase;
  const optimized = Math.max(0, best.subtotal - committed);
  const fromSwitch = best.kind === 'switch' ? existing.list - best.choice.list : 0;
  const fromRouting = best.kind === 'route' ? (existing.list - best.choice.list) * routedRequests / workload.requests : 0;
  const recommendation = {keep: `Keep ${selected.name}`, switch: `Switch to ${best.choice.model.name}`,
    route: `Route ${actualShare.toFixed(1)}% to ${best.choice.model.name}`};
  const explanation = {keep: 'Keeping the current model gave the lowest modeled cost after eligible cache and batch pricing.',
    switch: `${best.choice.model.name} meets the requested task tier and produced the lowest modeled cost.`,
    route: `Splitting traffic kept ${selected.name} on the remaining requests and gave the lowest modeled cost.`};
  return {
    ...base, status: 'priced' as const, currentMonthly: existing.list, optimizedMonthly: optimized,
    beforeCommitment: best.subtotal, monthlySavings: existing.list - optimized,
    annualSavings: (existing.list - optimized) * 12, reason: explanation[best.kind], recommendation: recommendation[best.kind],
    qualityNote: best.kind === 'keep' && existing.taskTier < minimum
      ? 'The current model is below the requested task tier and no cost-saving qualifying switch was selected.' : undefined,
    levers: {downgrade: fromSwitch, caching: best.caching, batch: best.batch, routing: fromRouting, committed},
    alternatives: {
      downgrade: replacements[0] ? {...optionDetails(workload, replacements[0]), savings: existing.list - replacements[0].list} : null,
      routing: minimum < 3 && existing.taskTier >= minimum && routedRequests > 0 && smallModels[0]
        ? {...optionDetails(workload, smallModels[0]), savings: (existing.list - smallModels[0].list) * routedRequests / workload.requests, share: actualShare}
        : null,
    },
    routingAssumption: `Assumes ${share}% of ${workload.task.toLowerCase()} requests are easy enough to route, rounded down to whole requests. Bounded extraction and summarisation get higher assumed shares than coding and multi-step work. Verify the split on your own traffic. Batch eligibility is assumed proportional across routed traffic.`,
    pricedModels: best.kind === 'route'
      ? [optionDetails(workload, existing), optionDetails(workload, best.choice)]
      : [optionDetails(workload, best.choice)],
  };
}

export function estimate(workloads: Workload[]) {
  const lines = workloads.map(estimateLine);
  const totals = lines.reduce((sum, line) => {
    if (line.status === 'priced') {
      sum.pricedLines++;
      sum.currentMonthly += line.currentMonthly;
      sum.optimizedMonthly += line.optimizedMonthly;
      sum.monthlySavings += line.monthlySavings;
      sum.annualSavings += line.annualSavings;
      sum.levers.downgrade += line.levers.downgrade;
      sum.levers.caching += line.levers.caching;
      sum.levers.batch += line.levers.batch;
      sum.levers.routing += line.levers.routing;
      sum.levers.committed += line.levers.committed;
    }
    return sum;
  }, {pricedLines: 0, currentMonthly: 0, optimizedMonthly: 0, monthlySavings: 0, annualSavings: 0,
    levers: {downgrade: 0, caching: 0, batch: 0, routing: 0, committed: 0}});
  const results = summarizeResults(totals.levers, totals.monthlySavings, totals.pricedLines === lines.length, process.env.METERLINE_BOOKING_URL?.trim());
  return {lines, totals, order, checkedOn: catalog.checkedOn, ...results};
}

import {parse} from 'csv-parse/sync';
import {providers} from './catalog.js';
import {workloadSchema} from '../validators/workload.js';

const aliases = {
  model: ['model', 'model_id', 'model_name'],
  requests: ['requests', 'request_count', 'num_requests', 'num_model_requests', 'model_requests', 'total_requests', 'number_of_requests'],
  input: ['input_tokens', 'total_input_tokens', 'prompt_tokens', 'input_token_count'],
  uncached: ['uncached_input_tokens', 'input_uncached_tokens', 'input_tokens_uncached', 'uncached_prompt_tokens'],
  read: ['cache_read_input_tokens', 'cached_input_tokens', 'input_cached_tokens'],
  write: ['cache_creation_input_tokens', 'cache_write_input_tokens', 'input_cache_write_tokens', 'cache_creation_tokens'],
  output: ['output_tokens', 'total_output_tokens', 'completion_tokens', 'output_token_count'],
};

function integer(value: string) {
  const text = value.trim().replace(/(?<=\d),(?=\d)/g, '');
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text))) throw new Error('Usage totals must be nonnegative whole numbers.');
  return Number(text);
}

export function importUsage(csv: string, providerId: 'OpenAI' | 'Anthropic', days: number, fallbackRequests?: number) {
  let records: string[][];
  try {
    records = parse(csv, {bom: true, skip_empty_lines: true, trim: true, max_record_size: 16000});
  } catch {
    throw new Error('The file is not a valid comma-separated usage CSV.');
  }
  const [headers, ...rows] = records;
  if (!headers || !rows.length) throw new Error('The CSV contains no usage rows.');
  const normalized = headers.map(value => value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/_$/, ''));
  const column = (key: keyof typeof aliases) => normalized.findIndex(value => aliases[key].includes(value));
  const modelColumn = column('model');
  const requestColumn = column('requests');
  const inputColumn = column('input');
  const uncachedColumn = column('uncached');
  const outputColumn = column('output');
  if (modelColumn < 0 || (inputColumn < 0 && uncachedColumn < 0) || outputColumn < 0) {
    throw new Error('Export usage grouped by model, with input and output token columns.');
  }
  const useFallback = requestColumn < 0;
  if (useFallback && (!fallbackRequests || new Set(rows.map(row => row[modelColumn])).size !== 1)) {
    throw new Error('Add a request-count column, or supply a request total for a single-model export.');
  }
  const provider = providers.find(item => item.id === providerId)!;
  const groups = new Map<string, {requests: number; input: number; output: number}>();
  const skipped = new Set<string>();
  const readColumn = column('read');
  const writeColumn = column('write');
  for (const row of rows) {
    const model = provider.models.find(item => item.id === row[modelColumn] || item.name.toLowerCase() === row[modelColumn].toLowerCase());
    if (!model) {
      skipped.add(row[modelColumn].slice(0, 120) || '(blank model)');
      continue;
    }
    const requests = useFallback ? 0 : integer(row[requestColumn]);
    const input = inputColumn >= 0 && !/(^uncached|^input_uncached)/.test(normalized[inputColumn])
      ? integer(row[inputColumn])
      : integer(row[uncachedColumn]) + (readColumn < 0 ? 0 : integer(row[readColumn] || '0'))
        + (writeColumn < 0 ? 0 : integer(row[writeColumn] || '0'));
    const output = integer(row[outputColumn]);
    if (!useFallback && requests === 0 && input === 0 && output === 0) continue;
    const totals = groups.get(model.id) ?? {requests: 0, input: 0, output: 0};
    totals.requests += requests;
    totals.input += input;
    totals.output += output;
    if (!Object.values(totals).every(Number.isSafeInteger)) throw new Error('The CSV totals exceed the supported range.');
    groups.set(model.id, totals);
  }
  const workloads = [...groups].map(([model, totals]) => {
    const requests = useFallback ? fallbackRequests! : totals.requests;
    return workloadSchema.safeParse({
      provider: providerId, model, requests: Math.round(requests * 30 / days),
      inputTokens: Math.round(totals.input / requests), outputTokens: Math.round(totals.output / requests),
      task: 'Chat', quality: 'Must stay frontier', prefix: 0, batch: 0,
    });
  });
  if (workloads.some(result => !result.success)) throw new Error('One or more imported totals are outside calculator limits.');
  return {
    workloads: workloads.flatMap(result => result.success ? [result.data] : []),
    skipped: [...skipped].slice(0, 20),
    skippedCount: skipped.size,
  };
}

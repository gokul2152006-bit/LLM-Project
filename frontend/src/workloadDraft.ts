export const storageKey = 'tokenwise-draft';
export const maxWorkloads = 20;

export const numberFields = [
  {key: 'requests', label: 'Monthly requests', min: 1, max: 1e9, step: 1, hint: ''},
  {key: 'inputTokens', label: 'Average input tokens per request', min: 0, max: 1e7, step: 1, hint: ''},
  {key: 'outputTokens', label: 'Average output tokens per request', min: 0, max: 1e7, step: 1, hint: ''},
  {key: 'prefix', label: 'Repeated input prefix (%)', min: 0, max: 100, step: 'any', hint: 'For example, a shared system prompt or context.'},
  {key: 'batch', label: 'Requests that can wait 24 hours (%)', min: 0, max: 100, step: 'any', hint: 'For example, requests from a nightly job.'},
] as const;

const defaults = {
  provider: 'OpenAI',
  model: '',
  requests: '1000',
  inputTokens: '100',
  outputTokens: '50',
  task: 'Chat',
  quality: 'Must stay frontier',
  prefix: '0',
  batch: '0',
};

export type WorkloadField = keyof typeof defaults;
export type Row = typeof defaults & {id: string; inferred?: WorkloadField[]};
export function workloadPayload(rows: Row[]) {
  return rows.map(row => ({
    provider: row.provider, model: row.model, task: row.task, quality: row.quality,
    requests: Number(row.requests), inputTokens: Number(row.inputTokens), outputTokens: Number(row.outputTokens),
    prefix: Number(row.prefix), batch: Number(row.batch),
  }));
}
export type Suggestion = {[Key in WorkloadField]: string | number | null} & {inferred: WorkloadField[]};
export const blank = (): Row => ({id: crypto.randomUUID(), ...defaults});

export function fromSuggestion(suggestion: Suggestion): Row {
  const {inferred, ...fields} = suggestion;
  const row = blank();
  for (const key of Object.keys(defaults) as WorkloadField[]) {
    row[key] = fields[key] === null ? '' : String(fields[key]);
  }
  return {...row, inferred};
}

export function isUntouched(row: Row) {
  return !row.inferred && (Object.keys(defaults) as WorkloadField[]).every(key => row[key] === defaults[key]);
}

function isRow(value: unknown): value is Row {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && row.id.length > 0
    && Object.keys(defaults).every(key => typeof row[key] === 'string')
    && (row.inferred === undefined || (Array.isArray(row.inferred) && row.inferred.every(key => Object.hasOwn(defaults, key))));
}

export function restore(): Row[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (Array.isArray(stored) && stored.length > 0 && stored.length <= maxWorkloads && stored.every(isRow)) {
      const seen = new Set<string>();
      return stored.map(({id, ...fields}) => {
        const rowId = seen.has(id) ? crypto.randomUUID() : id;
        seen.add(rowId);
        return {...fields, id: rowId};
      });
    }
  } catch {
    // Storage may have been blocked or cleared.
  }
  return [blank()];
}

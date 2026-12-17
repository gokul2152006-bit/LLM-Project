import {z} from 'zod';
import {providers} from '../services/catalog.js';
import {workloadFields} from './workload.js';

export const intakeRequest = z.object({description: z.string().trim().min(1).max(3000)}).strict();
const fields = workloadFields.shape;
const keys = workloadFields.keyof();

const suggestion = workloadFields.extend({
  provider: fields.provider.nullable(),
  model: fields.model.nullable(),
  requests: fields.requests.nullable(),
  inputTokens: fields.inputTokens.nullable(),
  outputTokens: fields.outputTokens.nullable(),
  task: fields.task.nullable(),
  quality: fields.quality.nullable(),
  prefix: fields.prefix.nullable(),
  batch: fields.batch.nullable(),
  inferred: z.array(keys).max(9),
}).superRefine((row, ctx) => {
  const provider = providers.find(entry => entry.id === row.provider);
  if ((row.provider !== null && !provider) || (row.model !== null && !provider?.models.some(model => model.id === row.model))) {
    ctx.addIssue({code: 'custom', path: ['model'], message: 'Invalid catalog selection'});
  }
  if (new Set(row.inferred).size !== row.inferred.length || row.inferred.some(key => row[key] === null)) {
    ctx.addIssue({code: 'custom', path: ['inferred'], message: 'Invalid inferred fields'});
  }
  if (keys.options.every(key => row[key] === null)) {
    ctx.addIssue({code: 'custom', message: 'Empty workload'});
  }
});

export const intakeOutput = z.object({workloads: z.array(suggestion).max(20)}).strict();

export const responseSchema = {
  type: 'object',
  required: ['workloads'],
  properties: {
    workloads: {
      type: 'array',
      items: {
        type: 'object',
        required: [...keys.options, 'inferred'],
        properties: {
          provider: {type: ['string', 'null']},
          model: {type: ['string', 'null']},
          requests: {type: ['integer', 'null']},
          inputTokens: {type: ['integer', 'null']},
          outputTokens: {type: ['integer', 'null']},
          task: {type: ['string', 'null']},
          quality: {type: ['string', 'null']},
          prefix: {type: ['number', 'null']},
          batch: {type: ['number', 'null']},
          inferred: {type: 'array', items: {type: 'string', enum: keys.options}},
        },
      },
    },
  },
};

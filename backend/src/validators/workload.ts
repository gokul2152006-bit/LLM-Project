import {z} from 'zod';
import {providers} from '../services/catalog.js';
import {tasks, qualityRequirements} from '../services/modelQuality.js';

export const workloadFields = z.object({
  provider: z.string().min(1).max(80),
  model: z.string().min(1).max(120),
  requests: z.number().int().min(1).max(1e9),
  inputTokens: z.number().int().min(0).max(1e7),
  outputTokens: z.number().int().min(0).max(1e7),
  task: z.enum(tasks),
  quality: z.enum(qualityRequirements),
  prefix: z.number().min(0).max(100),
  batch: z.number().min(0).max(100),
}).strict();

export const workloadSchema = workloadFields.superRefine(({provider, model}, ctx) => {
  const entry = providers.find(item => item.id === provider);
  if (!entry) {
    ctx.addIssue({code: 'custom', path: ['provider'], message: 'Choose a supported provider.'});
  } else if (!entry.models.some(item => item.id === model)) {
    ctx.addIssue({code: 'custom', path: ['model'], message: 'Choose a model from the selected provider.'});
  }
});

export const workloadsSchema = z.array(workloadSchema).min(1).max(20);
export const workloadSubmissionSchema = z.object({workloads: workloadsSchema}).strict();

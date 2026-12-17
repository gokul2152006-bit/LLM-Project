import {Router} from 'express';
import {z} from 'zod';
import {catalog} from './services/catalog.js';
import {saveLegacyResultInterest} from './services/leads.js';

const stackEntry = z.object({
  provider: z.string().min(1).max(80),
  model: z.string().min(1).max(120),
}).strict().refine(({provider, model}) => catalog.models.some(item => item.provider === provider && item.id === model));
const signup = z.object({
  kind: z.enum(['price-drop', 'meterline-call']),
  email: z.string().trim().max(254).email().transform(email => email.toLowerCase()),
  stack: z.array(stackEntry).min(1).max(20),
}).strict();

export function createResultsRouter(save = saveLegacyResultInterest) {
  const router = Router();
  router.post('/results/interest', async (req, res) => {
    const input = signup.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({error: 'Enter a valid email address and use a current workload estimate.'});
      return;
    }
    const {kind, email, stack} = input.data;
    const uniqueStack = [...new Map(stack.map(row => [JSON.stringify([row.provider, row.model]), row])).values()]
      .sort((a, b) => a.provider.localeCompare(b.provider) || a.model.localeCompare(b.model));
    try {
      if (!req.ip) throw new Error('Client IP unavailable');
      const retry = await save({kind, email, stack: uniqueStack}, req.ip);
      if (retry) {
        res.set('Retry-After', String(retry)).status(429).json({error: `Too many requests. Try again in about ${Math.ceil(retry / 60)} minute${retry > 60 ? 's' : ''}.`});
        return;
      }
      res.json({saved: true});
    } catch {
      res.status(503).json({error: 'Signup storage is temporarily unavailable. Please try again later.'});
    }
  });
  return router;
}

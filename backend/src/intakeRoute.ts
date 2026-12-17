import {Router} from 'express';
import {estimateIntakeCents, extractWorkloads} from './services/intake.js';
import {dayMs, intakeWindowMs, reserveIntake} from './services/intakeQuota.js';
import {intakeRequest} from './validators/intake.js';

export function createIntakeRouter(reserve = reserveIntake, extract = extractWorkloads) {
  const router = Router();
  router.post('/intake', async (req, res) => {
    const input = intakeRequest.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({error: 'Enter a description of 1–3,000 characters or fill in the manual form.'});
      return;
    }
    const key = process.env.GEMINI_API_KEY?.trim();
    if (process.env.AI_INTAKE_ENABLED !== 'true' || !key) {
      res.status(503).json({error: 'AI intake is off. You can enter your workload details below.'});
      return;
    }
    try {
      if (!req.ip) throw new Error('Client address unavailable');
      const now = Date.now();
      const quota = await reserve(req.ip, now, () => estimateIntakeCents(input.data.description, key));
      if (quota !== 'allowed') {
        const windowMs = quota === 'ip' ? intakeWindowMs : dayMs;
        const reset = (Math.floor((quota === 'ip' ? now : Date.now()) / windowMs) + 1) * windowMs;
        const seconds = Math.max(0, Math.ceil((reset - Date.now()) / 1000));
        res.set('Retry-After', String(seconds)).status(429).json({error: quota === 'ip'
          ? (seconds > 0 ? `Try extracting again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}, or use the manual form.`
            : 'The extraction limit has reset. Try again or use the manual form.')
          : 'AI intake has reached its daily limit. Try again after midnight UTC or use the manual form.'});
        return;
      }
    } catch {
      res.status(503).json({error: 'AI intake is temporarily unavailable. You can still use the manual form.'});
      return;
    }

    try {
      const result = await extract(input.data.description, key);
      if (!result.workloads.length) {
        res.status(422).json({error: 'No workloads were found. Add more detail or fill in the manual form.'});
        return;
      }
      res.json(result);
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        res.status(504).json({error: 'AI intake timed out. You can still use the manual form.'});
        return;
      }
      res.status(502).json({error: 'AI intake could not extract valid details. You can still use the manual form.'});
    }
  });
  return router;
}

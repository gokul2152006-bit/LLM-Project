import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import type {ErrorRequestHandler} from 'express';
import {catalog} from './services/catalog.js';
import {createIntakeRouter} from './intakeRoute.js';
import {createResultsRouter} from './resultsRoute.js';
import {createLeadRouter} from './leadRoute.js';
import {createShareRouter} from './shareRoute.js';
import {createBonusRouter, createPriceUnsubscribeRouter} from './bonusRoute.js';
import {estimate} from './services/costEngine.js';
import {workloadSubmissionSchema} from './validators/workload.js';
export const app=express();
app.disable('x-powered-by');app.use(helmet());app.use(express.json({limit:'32kb'}));
app.get('/api/health',(_req,res)=>res.json({status:'ok',database:mongoose.connection.readyState===1?'connected':'not connected'}));
app.get('/api/models', (_req, res) => res.json(catalog));

app.post(['/api/workloads/validate', '/api/estimate'], (req, res) => {
  const result = workloadSubmissionSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({
      error: 'Check your workload details.',
      issues: result.error.issues.map(({path, message}) => ({path, message})),
    });
    return;
  }
  res.json(req.path === '/api/estimate' ? estimate(result.data.workloads) : result.data);
});

app.use('/api', createIntakeRouter());
app.use('/api', createResultsRouter());
app.use('/api', createLeadRouter());
app.use('/api', createBonusRouter());
app.use(createPriceUnsubscribeRouter());
app.use(createShareRouter());
app.use('/api', (_req, res) => res.status(404).json({error: 'Endpoint not found.'}));

const jsonErrors: ErrorRequestHandler = (error, _req, res, next) => {
  if (error.type === 'entity.parse.failed') {
    res.status(400).json({error: 'Request body must be valid JSON.'});
  } else if (error.type === 'entity.too.large') {
    res.status(413).json({error: 'Request body is too large.'});
  } else {
    next(error);
  }
};
app.use('/api', jsonErrors);

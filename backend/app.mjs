import express from 'express';
import mongoose from 'mongoose';
import {app} from './dist/app.js';

const server = express();
let connection;

server.disable('x-powered-by');
server.use(async (_req, _res, next) => {
  if (process.env.MONGODB_URI && mongoose.connection.readyState !== 1) {
    connection ??= mongoose.connect(process.env.MONGODB_URI, {serverSelectionTimeoutMS: 5000});
    try {
      await connection;
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      const reason = /authentication failed|bad auth/i.test(message) ? 'authentication failed'
        : /querySrv|ENOTFOUND|ECONNREFUSED.*:53/i.test(message) ? 'DNS lookup failed'
        : /invalid scheme|connection string/i.test(message) ? 'invalid connection string'
        : /timed out|IP.*white.?list|ECONNREFUSED/i.test(message) ? 'database server unreachable'
        : 'connection failed';
      console.warn('MongoDB unavailable:', reason);
      // Manual estimates still work. Database-backed routes enforce their own availability checks.
    } finally {
      connection = undefined;
    }
  }
  next();
});
server.use(app);

export default server;

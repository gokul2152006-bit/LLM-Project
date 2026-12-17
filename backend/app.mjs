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
    } catch {
      // Manual estimates still work. Database-backed routes enforce their own availability checks.
    } finally {
      connection = undefined;
    }
  }
  next();
});
server.use(app);

export default server;

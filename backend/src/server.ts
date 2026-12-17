import 'dotenv/config';
import mongoose from 'mongoose';
import {app} from './app.js';
import {startPriceAlerts} from './services/priceAlerts.js';

const port = Number(process.env.PORT || 5002);

async function start() {
  if (process.env.MONGODB_URI) {
    await mongoose.connect(process.env.MONGODB_URI, {serverSelectionTimeoutMS: 5000});
    console.log('MongoDB connected');
  } else {
    console.log('MongoDB not configured; running without MongoDB');
  }

  const server = app.listen(port, '127.0.0.1', () => {
    console.log(`API listening at http://localhost:${port}`);
    startPriceAlerts();
    if (process.env.EMAIL_ENABLED === 'true') {
      const missing = ['EMAIL_FROM', 'RESEND_API_KEY', 'PUBLIC_APP_URL'].filter(name => !process.env[name]?.trim());
      if (missing.length) console.warn(`Report email requires these backend settings: ${missing.join(', ')}`);
    }
  });

  server.once('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`Port ${port} is already in use. If TokenWise is already running, use that instance or stop it before starting another.`);
    } else {
      console.error(`API failed to listen on port ${port} (${error.code ?? 'unknown error'}).`);
    }
    process.exitCode = 1;
    void mongoose.disconnect().catch(() => {
      console.error('MongoDB connection could not be closed after the startup error.');
    });
  });
}

start().catch(() => {
  console.error('Startup failed. Check database configuration and network access.');
  process.exit(1);
});

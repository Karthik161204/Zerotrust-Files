import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { apiLimit } from './middleware/rateLimit.js';
import routes from './routes/index.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  // CLOUDFLARE WORKER INTEGRATION POINT:
  // Behind Cloudflare (or any proxy) set TRUST_PROXY to the number of hops so req.ip is the real client.
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  app.use(helmet());
  app.use(cors({ origin: config.appUrl, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  // Download tokens travel in the URL path, so they are redacted from access logs.
  morgan.token('safe-url', (req) => req.originalUrl.replace(/\/downloads\/[^/?]+/, '/downloads/[redacted]'));
  if (config.env !== 'test') app.use(morgan(':method :safe-url :status :response-time ms'));

  // NOTE: there is deliberately no express.static for stored files. Ever.
  app.use('/api', apiLimit, routes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

import { connectDb } from './config/db.js';
import { config, validateConfig } from './config/env.js';
import { createApp } from './app.js';

validateConfig();
await connectDb();
createApp().listen(config.port, () => {
  console.log(`ZeroTrustFiles API listening on :${config.port} (${config.env})`);
});

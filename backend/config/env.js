import 'dotenv/config';

const bool = (v, d = false) => (v === undefined || v === '' ? d : String(v).toLowerCase() === 'true');
const int = (v, d) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : d);

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: int(process.env.PORT, 4000),
  mongoUri: process.env.MONGODB_URI,
  appUrl: process.env.APP_URL || 'http://localhost:5173',
  // Number of proxy hops in front of the app (0 = none). Needed so req.ip, and therefore rate limits
  // and audit logs, reflect the real client. Never set it to "true": that trusts spoofed headers.
  trustProxy: int(process.env.TRUST_PROXY, 0) > 0 ? int(process.env.TRUST_PROXY, 0) : false,
  rateLimit: {
    windowSeconds: int(process.env.RATE_LIMIT_WINDOW_SECONDS, 60),
    max: int(process.env.RATE_LIMIT_MAX, 300),
    sensitiveMax: int(process.env.RATE_LIMIT_SENSITIVE_MAX, 30),
  },

  storage: {
    provider: process.env.STORAGE_PROVIDER || 'local-dev',
    localDir: process.env.STORAGE_LOCAL_DIR || './.dev-storage',
    maxUploadBytes: int(process.env.MAX_UPLOAD_BYTES, 25 * 1024 * 1024),
    r2BucketName: process.env.R2_BUCKET_NAME || '',
  },

  downloads: {
    ttlSeconds: int(process.env.DOWNLOAD_TTL_SECONDS, 60),
    mechanism: process.env.DOWNLOAD_MECHANISM || 'dev-local',
  },

  identity: {
    devEnabled: bool(process.env.DEV_IDENTITY_ENABLED, false),
    cloudflareAccessEnabled: bool(process.env.CLOUDFLARE_ACCESS_ENABLED, false),
    cloudflareTeamDomain: process.env.CLOUDFLARE_ACCESS_TEAM_DOMAIN || '',
    cloudflareAud: process.env.CLOUDFLARE_ACCESS_AUD || '',
  },

  cloudflare: { workerUrl: process.env.CLOUDFLARE_WORKER_URL || '' },
};

export function validateConfig() {
  const problems = [];
  if (!config.mongoUri) problems.push('MONGODB_URI is required.');
  if (config.env === 'production' && config.identity.devEnabled) {
    problems.push('DEV_IDENTITY_ENABLED must be false in production.');
  }
  if (!config.identity.devEnabled && !config.identity.cloudflareAccessEnabled) {
    problems.push('Enable an identity source: DEV_IDENTITY_ENABLED (development) or CLOUDFLARE_ACCESS_ENABLED.');
  }
  if (problems.length) throw new Error(`Invalid configuration:\n - ${problems.join('\n - ')}`);
}

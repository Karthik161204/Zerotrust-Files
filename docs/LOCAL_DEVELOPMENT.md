# Local development

## Requirements
- Node.js 20 or newer
- A MongoDB instance you can reach (local `mongod`, Docker, or an Atlas cluster)

## Backend
```bash
cd backend
cp .env.example .env
# edit .env: set MONGODB_URI (for example mongodb://127.0.0.1:27017/zerotrustfiles)
npm install
npm run seed        # wipes and recreates demo data; refuses to run when NODE_ENV=production
npm run dev         # API on http://localhost:4000
```
Check it: `curl localhost:4000/api/health` should show `identitySource: "dev"` and `storageProvider: "local-dev"`.

## Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev         # http://localhost:5173, /api is proxied to http://localhost:4000
```
Use **Sign In** and pick Alice, Bob or Charlie. Open a second browser profile or a private window to act as a second user at the same time (the chosen user is kept per browser tab).

To point the proxy elsewhere: `VITE_PROXY_TARGET=http://host:port npm run dev`.

## Environment variables

### Backend (`backend/.env`)
| Variable | Default | Meaning |
|---|---|---|
| `NODE_ENV` | `development` | `production` disables seeding and refuses dev identity |
| `PORT` | `4000` | API port |
| `MONGODB_URI` | none, required | MongoDB connection string |
| `APP_URL` | `http://localhost:5173` | Allowed browser origin (CORS) |
| `STORAGE_PROVIDER` | `local-dev` | `local-dev` (development only) or `r2` (integration point) |
| `STORAGE_LOCAL_DIR` | `./.dev-storage` | Folder for the development provider. Never served statically |
| `MAX_UPLOAD_BYTES` | `26214400` | Upload size limit (25 MB) |
| `DOWNLOAD_TTL_SECONDS` | `60` | Lifetime of a download request |
| `RATE_LIMIT_WINDOW_SECONDS` | `60` | Rate-limit window |
| `RATE_LIMIT_MAX` | `300` | Requests per window per client address |
| `RATE_LIMIT_SENSITIVE_MAX` | `30` | Uploads and downloads per window per signed-in user |
| `TRUST_PROXY` | `0` | Proxy hops in front of the app, so the real client address is used. Never `true` |
| `DEV_IDENTITY_ENABLED` | `false` | Development identity header. Must be `false` in production |
| `CLOUDFLARE_ACCESS_ENABLED` | `false` | Use Cloudflare Access identity (not implemented yet) |
| `CLOUDFLARE_ACCESS_TEAM_DOMAIN` | empty | `https://<team>.cloudflareaccess.com` |
| `CLOUDFLARE_ACCESS_AUD` | empty | Access application AUD tag |
| `CLOUDFLARE_WORKER_URL` | empty | Worker base URL (integration point) |
| `R2_BUCKET_NAME` | empty | R2 bucket name (integration point) |

At startup the server requires `MONGODB_URI` and at least one identity source, and refuses `DEV_IDENTITY_ENABLED=true` with `NODE_ENV=production`.

### Frontend (`frontend/.env`)
| Variable | Meaning |
|---|---|
| `VITE_API_BASE` | API base path, default `/api` |
| `VITE_DEV_IDENTITY` | `true` shows the development sign-in and sends the dev header. Set `false` in production |
| `VITE_LOGOUT_URL` | Where Logout goes when dev identity is off (your Access logout URL) |

Vite variables are compiled into the browser bundle. Never put a secret in them.

## Tests and checks
```bash
cd backend
npm test                  # unit tests: permission rules, validation, file types, tokens, rate limiter, security events
npm run test:integration  # API tests against a real Express app and an in-memory MongoDB (see below)
npm run demo        # runs the five demo scenarios against a running, seeded backend
```
Start the backend with `DOWNLOAD_TTL_SECONDS=2` to let `npm run demo` check the expired-download scenario.

### Integration tests
`npm run test:integration` starts the real app against `mongodb-memory-server` (a throwaway MongoDB; the first run downloads a MongoDB binary, so it needs internet once) and local development storage in a temp folder. It does not touch your `.env` database. It covers 15 checks: identity (401 / `NOT_PROVISIONED`), your five demo scenarios including the audit records, explicit denies, download requests bound to a user, upload validation, sharing rules (cannot grant what you do not hold, cannot deny the owner), folder and file rules, admin gating, logs and security events.
If a check fails, the message names the expectation; that can point at a bug in the app or in the test, so read both.

## Bootstrapping an administrator outside the seed
```bash
node scripts/create-admin.js "Full Name" person@example.com
```
The email must match what the identity provider will present. Use this in environments where `npm run seed` is not allowed.

## Troubleshooting
| Symptom | Likely cause |
|---|---|
| Server exits with "Invalid configuration" | Missing `MONGODB_URI`, or no identity source enabled |
| Dev sign-in page shows an error | Backend not running, `DEV_IDENTITY_ENABLED` is not `true`, or database not seeded |
| 403 `NOT_PROVISIONED` | The email has no application user. Add one under Admin → Users, or run `create-admin.js` |
| Can't upload in "My Files" | Files must go inside a folder. Create a folder first |
| Upload rejected with 415 | Type not on the allow-list, or file contents don't match the extension |
| Download says "expired" | The request lifetime (`DOWNLOAD_TTL_SECONDS`) elapsed or it was already used. Request a new one |
| Seed fails with a duplicate-key error on folders | Old indexes from an earlier version. Drop the `folders` collection indexes and re-run the seed |

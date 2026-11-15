# Cloudflare integration guide

**Status: nothing in this repository is connected to Cloudflare, and nothing imitates it.**
This guide explains, for each real service, where it plugs in, what the code does today, and what you must add when you connect it.
It was written against Cloudflare's public documentation (Access JWT validation, the R2 Workers binding API) but has **not been exercised against a real Cloudflare account**. Check the current Cloudflare docs while you work.

## 1. The three integration points

| Service | Marker in code | File | Today | You add |
|---|---|---|---|---|
| Cloudflare Access (identity) | `CLOUDFLARE ACCESS WILL PROVIDE THE AUTHENTICATED IDENTITY HERE` | `backend/services/IdentityService.js` → `extractFromCloudflareAccess` | Returns `501 NOT_IMPLEMENTED` | Verify the Access JWT and return the email |
| Cloudflare Workers (gateway, downloads) | `CLOUDFLARE WORKER INTEGRATION POINT` | `backend/services/DownloadService.js` (`issue`, `redeem`), `backend/app.js` (`trust proxy`), `backend/models/DownloadRequest.js` (`mechanism`) | Development download mechanism (`dev-local`) issued by this app | A Worker, plus a `cloudflare-worker` mechanism in `DownloadService` |
| Cloudflare R2 (storage) | `CLOUDFLARE R2 INTEGRATION POINT` | `backend/services/storage/R2StorageProvider.js` | Every method returns `501` | Implement the five methods |

Frontend touch points (small): `frontend/src/services/api.js` (sends the Access session cookie, no dev header), `frontend/src/context/AuthContext.jsx` (`logout`), and the `VITE_*` variables.

Nothing else should need to change: controllers, `AuthorizationService`, audit logging, the admin screens and the UI talk only to these boundaries.

## 2. Target architecture

```text
Browser
   ↓  HTTPS, one hostname protected by an Access application
Cloudflare Access        authenticates the person; adds the Cf-Access-Jwt-Assertion header
   ↓
Cloudflare Worker        validates the Access JWT; forwards /api/* to the app; serves download links
   ↓                     ↘
Application API           Cloudflare R2 (private bucket, reached only through the Worker binding)
   ↓
IdentityService → AuthorizationService → AuditLogService  (ALLOW / DENY on every operation)
```

Trust rules to keep when you connect it:

1. **Every layer verifies; none assumes.** The Worker validates the Access JWT, and the application validates it again. Never trust a bare email header.
2. **The application origin is not reachable except through Cloudflare** (Cloudflare Tunnel, or network rules). Otherwise Access can be bypassed by calling the origin directly.
3. **The R2 bucket stays private.** Keep public access (r2.dev and custom public domains) disabled. Bytes leave only through the download flow.
4. **Authorization stays in the application.** Cloudflare Access answers "who is this?". It must not decide "may they read this file?". That is `AuthorizationService`, as today.

## 3. Cloudflare Access (identity)

### In Cloudflare
1. Zero Trust dashboard → Access → Applications → add a **self-hosted** application for the hostname that serves the UI and `/api`.
2. Add an identity provider (for example one-time PIN, or your organisation's SSO).
3. Add an **Allow** policy for the people who may sign in.
4. Copy the **Application Audience (AUD) tag** (application settings) and note your team domain `https://<team>.cloudflareaccess.com`.

### In the application
Set (backend `.env`, never in the repository):
```text
NODE_ENV=production
DEV_IDENTITY_ENABLED=false
CLOUDFLARE_ACCESS_ENABLED=true
CLOUDFLARE_ACCESS_TEAM_DOMAIN=https://<team>.cloudflareaccess.com
CLOUDFLARE_ACCESS_AUD=<AUD tag>
```

Replace the body of `extractFromCloudflareAccess` in `IdentityService.js`. Reference implementation (add the `jose` package when you do this; it is not a dependency today):
```js
import { createRemoteJWKSet, jwtVerify } from 'jose';

let jwks;
async function extractFromCloudflareAccess(req) {
  const team = config.identity.cloudflareTeamDomain;              // https://<team>.cloudflareaccess.com
  jwks ??= createRemoteJWKSet(new URL(`${team}/cdn-cgi/access/certs`));
  const token = req.get('cf-access-jwt-assertion');
  if (!token) throw Unauthenticated();
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: team, audience: config.identity.cloudflareAud });
    return { email: String(payload.email).toLowerCase() };
  } catch {
    throw Unauthenticated('Invalid or expired sign-in.');
  }
}
```
Cloudflare recommends validating the `Cf-Access-Jwt-Assertion` header rather than the `CF_Authorization` cookie, and fetching keys from the `/cdn-cgi/access/certs` endpoint instead of hard-coding a public key.

### What stays the same
- **Provisioning.** Access proves who someone is. They still need an application user with the same email, otherwise they get `403 NOT_PROVISIONED`. Create the first administrator with `node scripts/create-admin.js "Name" person@example.com`, then manage users under Admin → Users.
- **Groups come from the application database** (`userGroups`), not from Access. `IdentityContext.groups` is loaded per request.

### Frontend
```text
VITE_DEV_IDENTITY=false
VITE_LOGOUT_URL=https://<team>.cloudflareaccess.com/cdn-cgi/access/logout   # confirm the logout URL for your setup
```
With dev identity off, the UI sends no identity header; the Access session cookie travels with `credentials: 'include'`. The "Sign In" button goes straight to `/app`, because Access has already authenticated the visitor before the page loads.

## 4. Cloudflare R2 (storage)

Bucket: create it, keep public access disabled, and bind it to the Worker (`r2_buckets` with a `binding` name and the `bucket_name`).

The application only knows the `StorageProvider` contract. Map it to the R2 Workers binding like this:

| `StorageProvider` method | R2 binding call | Returns to the app |
|---|---|---|
| `upload(key, body, { contentType })` | `bucket.put(key, body, { httpMetadata: { contentType } })` | `{ size }` |
| `download(key)` | `bucket.get(key)` → `object.body` (stream) | `{ stream, size }`; missing → `NotFound` |
| `delete(key)` | `bucket.delete(key)` | nothing (idempotent) |
| `exists(key)` | `bucket.head(key) !== null` | boolean |
| `metadata(key)` | `bucket.head(key)` | `{ size, lastModified, contentType }` |

Two ways to reach R2 from the Node application. Choose one:

- **A. Worker as storage gateway (fits the Worker design).** `R2StorageProvider` calls the Worker at `CLOUDFLARE_WORKER_URL`. You implement internal routes in the Worker, for example `PUT|GET|HEAD|DELETE /internal/objects/<key>`, protected so only the application can call them (an Access service token, which uses the `Cf-Access-Client-Id` and `Cf-Access-Client-Secret` headers, or a shared secret stored as a Worker secret). This avoids putting R2 credentials in the application.
- **B. R2's S3-compatible API from Node.** Create an R2 API token and call R2 directly. This is Cloudflare R2, not AWS S3, but it needs an S3-style client library and R2 credentials in the application's environment.

Object keys are random (`objects/<uuid>`). **File names live only in MongoDB**, so an object uploaded by hand in the dashboard has no application record until it is created through the app.

Then set `STORAGE_PROVIDER=r2` and `R2_BUCKET_NAME=<bucket>`.

## 5. Cloudflare Worker (gateway and downloads)

Today `DownloadService` issues a random single-use token (hash stored in `downloadRequests`, `mechanism: 'dev-local'`) and streams the file through the Express app. That is a development mechanism and is not Cloudflare-secured.

Suggested production flow (design, not implemented):

1. **Issue.** The user asks for a download. `AuthorizationService` checks READ (unchanged, including the `DOWNLOAD / DENIED` audit record). The app creates a `downloadRequests` record with `mechanism: 'cloudflare-worker'` and returns `downloadUrl = <CLOUDFLARE_WORKER_URL>/dl/<token>`. The token is signed (for example HMAC-SHA256 over file, user, expiry and a nonce) with a secret shared between the application and the Worker.
2. **Validate in the Worker.** The Worker verifies the Access JWT, the signature, the expiry, and that the JWT's email matches the user the request was issued to.
3. **Re-authorize.** Keep today's rule that permission is checked again at the moment of use: the Worker asks the application to redeem the request (an internal endpoint, to be added, protected like the storage routes). The application re-checks READ, marks the request used, and writes the audit entry. The expired and already-used cases keep returning `403 DOWNLOAD_EXPIRED` / `DOWNLOAD_ALREADY_USED`, and are audited.
4. **Stream.** If the application says yes, the Worker streams `bucket.get(key).body` with `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.

The frontend contract (`POST /api/files/:id/download-request` → `{ downloadUrl, expiresAt, … }`) does not change. The only visible difference is `mechanism: "cloudflare-worker"` and a different `downloadUrl` host.

The Worker also forwards `/api/*` to the application origin and passes the `Cf-Access-Jwt-Assertion` header through unchanged. When requests reach the app through Cloudflare, set `TRUST_PROXY` to the number of proxy hops (marked in `app.js`) so audit logs and rate limits use the real client address.

## 6. What you must still build when you connect

| Item | Where |
|---|---|
| Verify Access JWT, return email | `IdentityService.extractFromCloudflareAccess` (section 3) |
| R2 storage provider | `R2StorageProvider` (section 4) |
| Worker: JWT validation, `/api/*` forwarding, `/dl/*`, internal storage routes | your Worker project (not in this repository) |
| `cloudflare-worker` mechanism: signed links, internal redeem endpoint | `DownloadService`, a new internal route |
| New secrets (signing secret, internal auth) | environment variables / Worker secrets, never committed |
| Proxy hops | set `TRUST_PROXY` (already supported in `backend/app.js`) so audit logs and rate limits see the real client |
| Edge rate limiting | Cloudflare rules. The app already has in-memory per-instance limits as a second layer |

## 7. Production checklist

- [ ] `NODE_ENV=production`, `DEV_IDENTITY_ENABLED=false` (the server refuses to start otherwise)
- [ ] `CLOUDFLARE_ACCESS_ENABLED=true` with team domain and AUD set; verification implemented and tested
- [ ] Origin only reachable through Cloudflare
- [ ] R2 bucket private; `STORAGE_PROVIDER=r2`
- [ ] `npm run seed` never run (it refuses in production); first admin created with `create-admin.js`
- [ ] Secrets only in environment variables or Worker secrets
- [ ] `APP_URL` set to the real origin; HTTPS only
- [ ] Edge rate limiting in place (the app's own limits are per instance), and `TRUST_PROXY` set to the real hop count
- [ ] Admin → Settings shows the expected identity source and storage provider

## 8. How to verify the connection

| Check | Expected |
|---|---|
| Open the site signed out | Cloudflare Access login, not the app |
| Call the API with a token for a different Access application (wrong AUD) | `401` |
| Sign in with an email that has no application user | `403 NOT_PROVISIONED` |
| `GET /api/me` after sign-in | `identitySource: "cloudflare-access"` |
| Bob requests `research.pdf` | `403`, and `DOWNLOAD / DENIED` in Admin → Access Logs |
| Use a download link after it expires | `403 DOWNLOAD_EXPIRED`, audited |
| Request an object URL straight from R2 | Not publicly reachable |
| Admin → Settings | Cloudflare Access enabled, storage provider `r2` |

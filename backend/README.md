# ZeroTrustFiles — Backend (Phases 1–2: foundation + file/folder/permission/download APIs)

Express + MongoDB. Authenticated != Authorized: every file operation passes through `AuthorizationService`.

## Run locally
```bash
cp .env.example .env        # set MONGODB_URI
npm install
npm run seed                # Alice, Bob, Charlie + sample folders/files/permissions
npm run dev                 # http://localhost:4000
npm test                    # unit tests (policy, upload validation, download rules; no database needed)
```

Try it (dev identity header, development only):
```bash
curl localhost:4000/api/health
curl -H "X-Dev-User-Email: alice@example.com" localhost:4000/api/me
curl localhost:4000/api/dev/users
```

API reference and demo scenarios: `docs/API.md`.

## Layout
- `models/` users, groups, userGroups, folders, files, permissions, auditLogs, downloadRequests
- `services/AuthorizationService.js` single place for ALLOW/DENY (rules in `utils/policy.js`)
- `services/IdentityService.js` produces the IdentityContext
- `services/AuditLogService.js` append-only audit trail
- `services/DownloadService.js` short-lived download requests (dev-local mechanism; Worker integration point)
- `services/BrowseService.js` permission-filtered listings (folder contents, recent, shared)
- `services/StorageService.js` + `services/storage/*` StorageProvider contract, dev provider, R2 stub

## Authorization rules
1. Walk from the target (file) up through parent folders; the closest level with a matching rule wins.
2. Within a level: explicit DENY > owner > explicit ALLOW.
3. No matching rule = DENY. Admin role never bypasses file permissions.

## Cloudflare integration points (none are implemented or faked)
| Marker | File |
|---|---|
| CLOUDFLARE ACCESS WILL PROVIDE THE AUTHENTICATED IDENTITY HERE | `services/IdentityService.js` |
| CLOUDFLARE R2 INTEGRATION POINT | `services/storage/R2StorageProvider.js` |
| CLOUDFLARE WORKER INTEGRATION POINT | `services/DownloadService.js` (DOWNLOAD_MECHANISM), `app.js` (trust proxy), `models/DownloadRequest.js` |

`DEV_IDENTITY_ENABLED` is refused at startup when `NODE_ENV=production`.

## API (all routes except `/api/health` and `/api/dev/users` need an identity)
Errors: `{ "error": { "code", "status", "message" } }`. 400 invalid, 401 unauthenticated, 403 unauthorized, 404 missing, 409 conflict, 413/415 upload limits.

| Method & path | Needs | Notes |
|---|---|---|
| `GET /api/me`, `GET /api/me/storage` | identity | caller + owned-storage totals |
| `GET /api/folders` | identity | top level, only what you may READ |
| `GET /api/folders/:id` | READ | folder, breadcrumbs, children you may READ, your `permissions` on each |
| `POST /api/folders` `{name, parentId\|null}` | WRITE on parent (none for top level) | creator becomes owner |
| `PATCH /api/folders/:id` `{name}` | WRITE | |
| `DELETE /api/folders/:id` | DELETE | empty folders only |
| `GET /api/files?view=recent\|shared\|mine&limit=` | identity | filtered by READ |
| `POST /api/files?folderId=` multipart `file` | WRITE on folder | authorized **before** the body is parsed |
| `GET /api/files/:id` | READ | details; access list only if you hold SHARE |
| `PATCH /api/files/:id` `{name}` | WRITE | extension cannot change |
| `DELETE /api/files/:id` | DELETE | removes grants, revokes pending downloads |
| `POST /api/files/:id/download-request` | READ | returns `{downloadUrl, expiresAt}` (dev mechanism) |
| `GET /api/downloads/:token` | the same user | single use, expiring, READ re-checked |
| `GET /api/permissions/:resourceId?type=file\|folder` | SHARE | grants + user/group directory |
| `POST /api/permissions` | SHARE | cannot grant what you do not hold; cannot DENY the owner |
| `DELETE /api/permissions/:id` | SHARE | |
| `GET /api/activity?action=&result=&page=&limit=` | identity | your own audit entries |

## Rate limiting
In-memory, per instance: all API calls per client address (`RATE_LIMIT_MAX` per `RATE_LIMIT_WINDOW_SECONDS`) and, per signed-in user, uploads and download requests/redemptions (`RATE_LIMIT_SENSITIVE_MAX`). Exceeding a limit returns `429 RATE_LIMITED` with `Retry-After`.

## Notes
- Download links use the **development** mechanism (`mechanism: "dev-local"`). They are not Cloudflare-secured. Browsers cannot attach the dev identity header to a plain link, so the frontend fetches the URL with the header and saves the blob.
- Short TTL demo: set `DOWNLOAD_TTL_SECONDS=2`, request a download, wait, redeem -> `403 DOWNLOAD_EXPIRED` + audit entry.
- Allowed upload types: pdf, png, jpg, jpeg, gif, docx, xlsx, pptx, txt, md, csv, json (extension, declared MIME and magic bytes must agree). Files must go into a folder.

## Admin API (`/api/admin/*`: authenticated AND `role = admin`)
Non-admin attempts return 403 and are recorded (`ADMIN_ACCESS` / `DENIED` / `NOT_ADMIN`), which then appears as a security event.
The admin role never bypasses file permissions, and no admin endpoint returns file contents.

| Method & path | Notes |
|---|---|
| `GET /overview` | totals, storage, access/denied request counts, recent security events |
| `GET /users`, `POST /users`, `PATCH /users/:id`, `PUT /users/:id/groups` | app-level metadata; cannot demote or suspend yourself |
| `GET /groups`, `POST /groups`, `PATCH /groups/:id`, `DELETE /groups/:id` | deleting removes memberships and the group's grants |
| `GET /files?q=&page=&limit=` | metadata inventory |
| `GET /permissions?resourceType=&page=&limit=` | read-only list of all grants/denials |
| `GET /logs?user=&resource=&action=&result=&from=&to=&page=&limit=` | audit log |
| `GET /security-events?type=&days=` | derived from DENIED entries; includes 3+ denials in 15 minutes |
| `GET /settings` | read-only configuration status; never returns secret values |

Every admin change is written to the audit log as `ADMIN_CHANGE`.

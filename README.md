# ZeroTrustFiles

Private file storage where **being signed in never means being allowed in**. Every file operation is checked against the caller's identity, groups and the permissions set on the file or folder, and every important decision is written to an audit log.

> **Cloudflare status:** Cloudflare Access, Workers and R2 are **not connected** in this codebase, and nothing here imitates them.
> The application is built around clean integration points so you can connect the real services yourself.
> Until then it runs on a development identity and a local development storage folder, both clearly labeled as such.

## Problem

Traditional private file storage tends to rely on broad assumptions: "they logged in, so they can see the shared drive", or "the link works, so the person holding it may download". Those assumptions fail when accounts are shared, links leak, or permissions change after access was granted.

## Solution

Identity-aware access with granular permissions and an audit trail:

- **Authenticated is not authorized.** Authentication only establishes *who* is calling. A separate `AuthorizationService` decides *what* they may do, on every request.
- **Default deny.** No matching permission means no access. The admin role does not bypass file permissions.
- **Fine-grained permissions.** READ, WRITE, DELETE and SHARE can be granted or explicitly denied to users and groups, on folders (inherited by their contents) and on individual files.
- **Short-lived, single-use downloads,** re-authorized at the moment of use.
- **Audit everything that matters,** including denials, and surface suspicious patterns as security events.

## Architecture

```text
Browser
   ↓
Cloudflare Access        ← authentication (identity)         [integration point]
   ↓
Cloudflare Worker        ← request gateway / download validation [integration point]
   ↓
Application API          ← Express: IdentityService → AuthorizationService → AuditLogService
   ↓
Authorization            ← ALLOW / DENY on every operation
   ↓
Cloudflare R2            ← object storage (private bucket)   [integration point]
```

Inside the application, the same boundaries exist as code:

```text
HTTP request
   → authenticate            middleware/identity.js            produces IdentityContext
   → controller              controllers/*                     validates input
   → AuthorizationService    services/AuthorizationService.js  ALLOW / DENY (+ reason)
   → AuditLogService         services/AuditLogService.js       records the outcome
   → StorageService          services/StorageService.js        → StorageProvider (dev | R2)
```

## Cloudflare components

| Component | Role | Where it connects | Status |
|---|---|---|---|
| Cloudflare Access | Authentication, supplies the verified identity | `backend/services/IdentityService.js` (`extractFromCloudflareAccess`) | Not connected. Stub returns 501 |
| Cloudflare Workers | Request gateway, download validation | `backend/services/DownloadService.js`, `backend/app.js`, `models/DownloadRequest.js` (`mechanism`) | Not connected. Development download mechanism is used |
| Cloudflare R2 | Private object storage | `backend/services/storage/R2StorageProvider.js` | Not connected. Stub returns 501 |

Step-by-step connection instructions: [docs/CLOUDFLARE_INTEGRATION.md](docs/CLOUDFLARE_INTEGRATION.md).

## Features

- Landing page, user dashboard, file manager (folders, breadcrumbs, upload with progress, rename, delete, download, details)
- Users and groups (a user can be in many groups); user, group, folder and file permissions with explicit deny
- Manage Access screens; file details with who-has-access (for people who can share)
- Activity page for users; separate admin dashboard (overview, users, groups, files, permissions, access logs, security events, settings)
- Security: input validation, file type allow-list with content check, size limit, protected admin routes, proper status codes, no secrets in the frontend, configuration through environment variables

## Project structure

```text
ZeroTrustFiles/
├── backend/  # Express API
│   ├── config/  # Environment and database
│   │   ├── db.js
│   │   └── env.js
│   ├── controllers/  # Request handlers
│   │   ├── activityController.js
│   │   ├── adminController.js
│   │   ├── downloadController.js
│   │   ├── fileController.js
│   │   ├── folderController.js
│   │   ├── permissionController.js
│   │   └── systemController.js
│   ├── middleware/  # Identity gate, upload guard, error handling
│   │   ├── errorHandler.js
│   │   ├── identity.js
│   │   └── upload.js
│   ├── models/  # MongoDB models
│   │   ├── AuditLog.js
│   │   ├── DownloadRequest.js
│   │   ├── File.js
│   │   ├── Folder.js
│   │   ├── Group.js
│   │   ├── Permission.js
│   │   ├── User.js
│   │   └── UserGroup.js
│   ├── routes/  # REST routes
│   │   ├── activity.js
│   │   ├── admin.js
│   │   ├── downloads.js
│   │   ├── files.js
│   │   ├── folders.js
│   │   ├── index.js
│   │   └── permissions.js
│   ├── scripts/  # demo.mjs, create-admin.js
│   │   ├── create-admin.js
│   │   └── demo.mjs
│   ├── seed/  # Demo data (development only)
│   │   └── seed.js
│   ├── services/  # Business logic (authorization, identity, audit, storage, downloads, admin)
│   │   ├── storage/  # StorageProvider contract, dev provider, R2 stub
│   │   │   ├── LocalDevStorageProvider.js
│   │   │   ├── R2StorageProvider.js  # CLOUDFLARE R2 INTEGRATION POINT
│   │   │   └── StorageProvider.js
│   │   ├── AdminService.js
│   │   ├── AuditLogService.js  # Audit trail
│   │   ├── AuthorizationService.js  # THE place for ALLOW / DENY
│   │   ├── DownloadService.js  # Dev download flow (CLOUDFLARE WORKER INTEGRATION POINT)
│   │   ├── IdentityService.js  # IdentityContext (Cloudflare Access integration point)
│   │   ├── PermissionService.js
│   │   ├── SecurityEventService.js
│   │   └── StorageService.js
│   ├── test/  # Unit tests (+ test/integration/ API tests)
│   │   ├── downloadToken.test.js
│   │   ├── fileTypes.test.js
│   │   ├── policy.test.js
│   │   ├── securityEvents.test.js
│   │   └── validation.test.js
│   ├── utils/  # Pure helpers (policy, validation, file types, tokens)
│   │   ├── asyncHandler.js
│   │   ├── constants.js
│   │   ├── downloadToken.js
│   │   ├── errors.js
│   │   ├── fileTypes.js
│   │   ├── http.js
│   │   ├── policy.js  # Pure permission rules
│   │   ├── schema.js
│   │   ├── securityEvents.js
│   │   ├── serializers.js
│   │   └── validation.js
│   ├── .env.example
│   ├── .gitignore
│   ├── README.md
│   ├── app.js
│   ├── package.json
│   └── server.js
├── docs/  # Documentation
├── frontend/  # React + Vite + Tailwind UI
│   ├── src/
│   │   ├── components/  # Shared UI
│   │   │   ├── admin/  # Admin screens
│   │   │   │   └── AdminUI.jsx
│   │   │   ├── FileRows.jsx
│   │   │   ├── FolderModals.jsx
│   │   │   ├── Icon.jsx
│   │   │   ├── Toast.jsx
│   │   │   ├── UploadModal.jsx
│   │   │   └── ui.jsx
│   │   ├── context/  # Auth context
│   │   │   └── AuthContext.jsx
│   │   ├── hooks/  # Data hooks
│   │   │   └── useFetch.js
│   │   ├── layouts/  # User and admin layouts
│   │   │   ├── AdminLayout.jsx
│   │   │   └── AppLayout.jsx
│   │   ├── pages/  # Screens
│   │   │   ├── admin/  # Admin screens
│   │   │   │   ├── AdminHeader.jsx
│   │   │   │   ├── AdminSettings.jsx
│   │   │   │   ├── Files.jsx
│   │   │   │   ├── Groups.jsx
│   │   │   │   ├── Logs.jsx
│   │   │   │   ├── Overview.jsx
│   │   │   │   ├── Permissions.jsx
│   │   │   │   ├── Security.jsx
│   │   │   │   └── Users.jsx
│   │   │   ├── Activity.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── DevSignIn.jsx
│   │   │   ├── FileDetails.jsx
│   │   │   ├── FileListPage.jsx
│   │   │   ├── FileManager.jsx
│   │   │   ├── Landing.jsx
│   │   │   ├── ManageAccess.jsx
│   │   │   ├── NotFound.jsx
│   │   │   └── Settings.jsx
│   │   ├── services/  # Business logic (authorization, identity, audit, storage, downloads, admin)
│   │   │   ├── api.js
│   │   │   └── devIdentity.js
│   │   ├── utils/  # Pure helpers (policy, validation, file types, tokens)
│   │   │   ├── audit.js
│   │   │   ├── errors.js
│   │   │   ├── fileTypes.js
│   │   │   └── format.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── .gitignore
│   ├── README.md
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.js
└── README.md
```

## Quick start

```bash
# 1. backend
cd backend
cp .env.example .env            # set MONGODB_URI
npm install
npm run seed                    # demo users, folders, files, permissions
npm run dev                     # http://localhost:4000

# 2. frontend (new terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                     # http://localhost:5173
```

Open http://localhost:5173, press **Sign In**, and choose a demo user. Full instructions: [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md).

## Demo users and data

| User | Group | Role | Access in the seed |
|---|---|---|---|
| Alice | Research | user | READ on `Research/` |
| Bob | Students | user | READ on `College/`, explicitly denied `confidential-report.pdf` |
| Charlie | Administrators | admin | owns everything; READ/WRITE through the Administrators group |

Folders: `Research/` (research.pdf, confidential-report.pdf), `College/` (dbms.pdf, operating-systems.pdf), `Admin/` (admin-report.pdf).
The five demo scenarios, with expected results and an automated check, are in [docs/DEMO.md](docs/DEMO.md).

## Documentation

| Document | Contents |
|---|---|
| [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md) | Setup, environment variables, tests, troubleshooting |
| [docs/API.md](docs/API.md) | Every endpoint, permissions, errors |
| [docs/DATABASE.md](docs/DATABASE.md) | Collections, relationships, indexes, authorization rules |
| [docs/CLOUDFLARE_INTEGRATION.md](docs/CLOUDFLARE_INTEGRATION.md) | Each integration point and how to connect the real services |
| [docs/DEMO.md](docs/DEMO.md) | The five scenarios and the manual Cloudflare demonstration plan |

## Security model in one page

1. **Identity** comes only from `IdentityService`. Today: a development header (refused when `NODE_ENV=production`). Later: a verified Cloudflare Access JWT. A user who is authenticated but unknown to the application gets 403 `NOT_PROVISIONED`.
2. **Authorization** lives in one service. Rules: the closest level with a matching rule wins; within a level explicit DENY beats ownership beats ALLOW; nothing matching means DENY.
3. **Uploads** are authorized before the body is read, then checked for extension, declared type and file signature, and size.
4. **Downloads** are two steps: request (authorization) then redeem (token valid, not expired, not used, same user, permission checked again).
5. **Files are never served statically.** Bytes leave only through the download flow.
6. **Audit log** is append-only from the application's point of view; denials and admin changes are recorded.

## Known limitations

- Uploads are buffered in memory up to `MAX_UPLOAD_BYTES` (default 25 MB). Larger files need streaming to storage.
- Rate limiting is in memory and per server instance: every API request per client address, plus a stricter per-user limit on uploads and downloads (`RATE_LIMIT_*`). Behind several instances or Cloudflare, also limit at the edge.
- Deleting a non-empty folder is opt-in (`?recursive=true`) and all or nothing: you need DELETE on every item inside, and it is capped at 5,000 items. Deletion is permanent: there is no move, copy, versioning or trash.
- "Shared With Me" and "Recent Files" load the folder tree in memory, which is fine for small and medium drives.
- Admin Permissions view is read-only by design.
- Tests: unit tests cover the pure logic (permission rules, validation, file types, download tokens, rate limiter, security events). `npm run test:integration` adds 15 API-level checks against an in-memory MongoDB; it was written but has not been run by the author, so treat its first run as a verification step. There are no browser UI tests.
- The Cloudflare integration points are documented but have not been exercised against a real Cloudflare account.

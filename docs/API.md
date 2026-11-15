# API reference

Base path: `/api`. JSON in, JSON out (uploads are `multipart/form-data`).

## Authentication and authorization

Every route except `GET /api/health` and `GET /api/dev/users` needs an **identity**:

- **Development:** send `X-Dev-User-Email: alice@example.com`. Only works when `DEV_IDENTITY_ENABLED=true`, and the server refuses to start with that setting in production. This is not Cloudflare Access.
- **Production:** the verified Cloudflare Access identity (integration point, not implemented yet). See [CLOUDFLARE_INTEGRATION.md](CLOUDFLARE_INTEGRATION.md).

Having an identity grants nothing by itself. The "Needs" column shows the permission each handler checks through `AuthorizationService`. `READ`, `WRITE`, `DELETE`, `SHARE` are checked on the file or folder (with inheritance from parent folders).

## Errors

```json
{ "error": { "code": "FORBIDDEN", "status": 403, "message": "…", "details": { "reason": "NO_MATCHING_GRANT" } } }
```

| Status | Code | Meaning |
|---|---|---|
| 400 | `INVALID_REQUEST`, `INVALID_ID`, `INVALID_JSON`, `INVALID_UPLOAD` | Malformed input |
| 401 | `UNAUTHENTICATED` | No identity |
| 403 | `FORBIDDEN` | Authenticated, not authorized (`details.reason`: `NO_MATCHING_GRANT`, `EXPLICIT_DENY`, `CANNOT_GRANT_UNHELD_ACTION`, …) |
| 403 | `NOT_PROVISIONED` | Signed in, but no application user with that email |
| 403 | `DOWNLOAD_EXPIRED`, `DOWNLOAD_ALREADY_USED`, `DOWNLOAD_REVOKED` | Download request no longer valid |
| 404 | `NOT_FOUND`, `ROUTE_NOT_FOUND` | Missing resource or route |
| 409 | `CONFLICT` | Name already used, or folder not empty |
| 413 | `FILE_TOO_LARGE` | Over `MAX_UPLOAD_BYTES` |
| 415 | `UNSUPPORTED_FILE_TYPE` | Extension, declared type or file contents not allowed |
| 429 | `RATE_LIMITED` | Too many requests. See the `Retry-After` header |
| 500 | `INTERNAL_ERROR` | Server error (details are logged, not returned) |
| 501 | `NOT_IMPLEMENTED` | Cloudflare integration point not connected |

## System

| Method & path | Needs | Response |
|---|---|---|
| `GET /health` | none | `{ status, storageProvider, identitySource }` |
| `GET /dev/users` | none, dev only | seeded users for the development identity switcher |
| `GET /me` | identity | `{ id, email, name, role, groups: [{id, name}], identitySource }` |
| `GET /me/storage` | identity | `{ usedBytes, fileCount, maxUploadBytes }` (files you own) |

## Folders

Item objects include `permissions`: the actions the **caller** holds on that item.

| Method & path | Needs | Notes |
|---|---|---|
| `GET /folders` | identity | Top level. `{ folder: null, breadcrumbs: [], folders: [...], files: [] }`, only items you may READ |
| `GET /folders/:id` | READ | `{ folder, breadcrumbs, folders, files }`. Breadcrumbs include only ancestors you may READ |
| `POST /folders` `{ name, parentId }` | WRITE on parent; none for top level (`parentId: null`) | 201. Creator becomes owner. Audit `CREATE_FOLDER` |
| `PATCH /folders/:id` `{ name }` | WRITE | Audit `RENAME` |
| `DELETE /folders/:id[?recursive=true]` | DELETE | 204. Without the flag: empty folders only, else 409. With `recursive=true`: deletes the folder and everything inside, **all or nothing**: you need DELETE on every folder and file inside (same rules as a single delete). Otherwise `403 DELETE_BLOCKED` with only a count in `details.blocked`, and nothing is deleted. `413 TREE_TOO_LARGE` above 5,000 items. Each removed item is audited as `DELETE`, plus one entry for the folder |

## Files

| Method & path | Needs | Notes |
|---|---|---|
| `GET /files?view=recent\|shared\|mine&limit=` | identity | `{ files }`. `recent`/`shared` only include files you may READ |
| `POST /files?folderId=…` multipart field `file` | WRITE on folder | 201. The folder is authorized **before** the body is read. Allowed types: pdf, png, jpg, jpeg, gif, docx, xlsx, pptx, txt, md, csv, json. Audit `UPLOAD` |
| `GET /files/:id` | READ | Details: `owner`, `breadcrumbs`, `permissions`, `recentActivity`, and `access` (list of grants) only if you hold SHARE. Audit `VIEW` |
| `PATCH /files/:id` `{ name }` | WRITE | Extension cannot change. Audit `RENAME` |
| `DELETE /files/:id` | DELETE | 204. Removes record, grants, stored object; revokes pending downloads. Audit `DELETE` |
| `POST /files/:id/download-request` | READ | 201 `{ downloadUrl, expiresAt, expiresInSeconds, fileName, mechanism }`. Denied attempts are audited as `DOWNLOAD` / `DENIED` |

## Downloads

| Method & path | Needs | Notes |
|---|---|---|
| `GET /downloads/:token` | the user the request was issued to | Streams the file as an attachment. Checks: token exists, same user, not expired, not used, READ permission **again**, then single-use claim. Audit `DOWNLOAD` (`SUCCESS`, `DENIED` with reason, or `FAILED`) |

`mechanism` is `dev-local` today. It is issued and validated by this application and is **not** Cloudflare-secured. Tokens are 256-bit random values; only a SHA-256 hash is stored.

## Permissions

| Method & path | Needs | Notes |
|---|---|---|
| `GET /permissions/:resourceId?type=file\|folder` | SHARE | `{ resource, grants: [...], directory: { users, groups } }`. Grants include inherited ones (`inherited: true`) |
| `POST /permissions` | SHARE | Body below. Upserts one subject's entry for one effect |
| `DELETE /permissions/:id` | SHARE on its resource | 204 |

```json
{ "resourceType": "file", "resourceId": "…", "subjectType": "group", "subjectId": "…",
  "actions": ["READ", "WRITE"], "effect": "ALLOW" }
```

Rules: you can only grant actions you hold yourself; you cannot DENY the resource owner (directly or through a group); setting an effect removes the overlapping actions from the subject's opposite-effect entry. Audit `SHARE`.

## Activity

| Method & path | Needs | Notes |
|---|---|---|
| `GET /activity?action=&result=&page=&limit=` | identity | Your own entries only. `{ items, total, page, limit }` |

Actions: `UPLOAD`, `DOWNLOAD`, `DELETE`, `RENAME`, `SHARE`, `VIEW`, `CREATE_FOLDER`, `ADMIN_ACCESS`, `ADMIN_CHANGE`. Results: `SUCCESS`, `DENIED`, `FAILED`.

## Admin (`/admin/*`)

Needs identity **and** `role = admin`. Non-admins get 403 and the attempt is recorded (`ADMIN_ACCESS` / `DENIED` / `NOT_ADMIN`). The admin role never grants access to file contents.

| Method & path | Notes |
|---|---|
| `GET /admin/overview` | `totalUsers`, `totalFiles`, `totalStorageBytes`, `accessRequests` (all audit entries), `deniedRequests`, `recentSecurityEvents` |
| `GET /admin/users` | users with their groups |
| `POST /admin/users` `{ name, email, role? }` | 201 |
| `PATCH /admin/users/:id` `{ name?, role?, status? }` | Cannot remove your own admin role or suspend yourself |
| `PUT /admin/users/:id/groups` `{ groupIds }` | Replaces the user's memberships |
| `GET /admin/groups` | with members |
| `POST /admin/groups` `{ name, description? }` / `PATCH /admin/groups/:id` | |
| `DELETE /admin/groups/:id` | Removes memberships and the group's grants |
| `GET /admin/files?q=&page=&limit=` | Metadata only |
| `GET /admin/permissions?resourceType=&page=&limit=` | Read-only list of all grants and denials |
| `GET /admin/logs?user=&resource=&action=&result=&from=&to=&page=&limit=` | Audit log. `from`/`to` are ISO dates |
| `GET /admin/security-events?type=&days=` | Derived from DENIED entries. Types: `MULTIPLE_DENIED` (3+ denials by one user in 15 minutes), `UNAUTHORIZED_ACCESS`, `EXPIRED_DOWNLOAD`, `INVALID_REQUEST`, `UNAUTHORIZED_ADMIN` |
| `GET /admin/settings` | Configuration status; never returns secret values |

Every admin change is recorded as `ADMIN_CHANGE`.

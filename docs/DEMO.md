# Demo guide

Two parts: the five application scenarios (they work today, with the development identity), and a plan for manually demonstrating the real Cloudflare services (which needs the integration code from [CLOUDFLARE_INTEGRATION.md](CLOUDFLARE_INTEGRATION.md)).

## Before you start
```bash
cd backend && npm run seed && npm run dev     # fresh demo data; the seed also clears the audit log
cd frontend && npm run dev                    # http://localhost:5173
```
Use a separate browser profile or private window per user, because the chosen demo user is kept per browser tab. Sign in with the **Sign In** button and pick the user.

Quick automated check of all five scenarios (backend must be running and seeded):
```bash
cd backend && npm run demo
```
Scenario 5 is only checked if the backend was started with `DOWNLOAD_TTL_SECONDS=2`; otherwise it is reported as `SKIP`.

Helper for the curl examples (development identity header):
```bash
API=http://localhost:4000/api
as() { curl -s -H "X-Dev-User-Email: $1" "${@:2}"; }
as charlie@example.com $API/folders                       # find the ids of Research, College, Admin
as charlie@example.com $API/folders/<RESEARCH_ID>         # find the id of research.pdf
```

## Scenario 1. Alice can reach Research, not Admin
1. Sign in as **Alice** → **My Files**. You see `Research`. You do not see `College` or `Admin`.
2. Open `Research`: `research.pdf` and `confidential-report.pdf` are listed.
3. Try the Admin folder directly (use the id from the helper above): open `http://localhost:5173/app/files/<ADMIN_ID>`.
   - Expected: **Access Denied** screen, "You are authenticated, but you do not have permission to access this folder."
   - API equivalent: `as alice@example.com -i $API/folders/<ADMIN_ID>` → `403`.

## Scenario 2. Bob can reach College, not Research
1. Sign in as **Bob** → **My Files**. You see `College` with `dbms.pdf` and `operating-systems.pdf`. No `Research`, no `Admin`.
2. Open `http://localhost:5173/app/files/<RESEARCH_ID>` → **Access Denied**.

## Scenario 3. Bob attempts a Research file directly
```bash
as bob@example.com -i -X POST $API/files/<RESEARCH_PDF_ID>/download-request
```
- Expected: `HTTP/1.1 403`, `{"error":{"code":"FORBIDDEN", …, "details":{"reason":"NO_MATCHING_GRANT"}}}`
- Audit: Bob → `research.pdf` → `DOWNLOAD` → `DENIED`.
  - As Bob: **Activity** shows "Access denied: research.pdf".
  - As Charlie: **Administration → Access Logs**, filter user `bob`, result `DENIED`.
- In the UI, opening `http://localhost:5173/app/file/<RESEARCH_PDF_ID>` as Bob shows **Access Denied** and records a `VIEW` / `DENIED` entry.
- Also try Bob on `confidential-report.pdf`: it is explicitly denied (`EXPLICIT_DENY`) even though that file would otherwise be inside folders he could read elsewhere.

## Scenario 4. Alice downloads
In the UI: Alice → Research → `research.pdf` → **Download** (or file details → **Download**).
The application performs: identity check → permission check → download request → file retrieval.

Same flow by hand:
```bash
as alice@example.com -X POST $API/files/<RESEARCH_PDF_ID>/download-request     # 201 { downloadUrl, expiresAt, mechanism: "dev-local" }
as alice@example.com "http://localhost:4000<downloadUrl>" -o research.pdf        # 200, a real PDF
as alice@example.com -i "http://localhost:4000<downloadUrl>"                    # again → 403 DOWNLOAD_ALREADY_USED
```
- Audit: Alice → `research.pdf` → `DOWNLOAD` → `SUCCESS`. The reuse attempt is recorded as `DENIED` (`DOWNLOAD_ALREADY_USED`).
- Say clearly while demoing: the link mechanism is the **development** mechanism, not Cloudflare-secured.

## Scenario 5. An expired download request
1. Restart the backend with a short lifetime: `DOWNLOAD_TTL_SECONDS=2 npm run dev`.
2. Request a download as Alice (as in Scenario 4), wait 3 seconds, then use the link.
   - Expected: `403`, code `DOWNLOAD_EXPIRED`, message "This download request is no longer valid. Please request a new download."
3. Audit: Alice → `research.pdf` → `DOWNLOAD` → `DENIED`, reason `DOWNLOAD_EXPIRED`.
4. As Charlie: **Administration → Security Events** shows "Expired download request".

## Showing the admin side
Sign in as **Charlie** → **Administration**.
- **Overview:** the Denied Requests card now counts the denials above; Recent Security Activity lists them.
- **Access Logs:** filter by user, resource, action, result, date.
- **Security Events:** unauthorized access, expired download request, and (if you make three denied attempts as one user within 15 minutes) "Multiple denied attempts".
- **Permissions:** the grants behind the scenarios (Alice and the Research group on `Research`, Bob and Students on `College`, Bob denied on `confidential-report.pdf`).
- Point out that Charlie, an administrator, still cannot read file contents without file permission, and the Files screen shows metadata only. Charlie can download in the demo because he owns the seeded content, not because of the admin role.

## Expected audit trail after Scenarios 3 to 5
| User | Resource | Action | Result | Reason |
|---|---|---|---|---|
| Bob | research.pdf | DOWNLOAD | DENIED | NO_MATCHING_GRANT |
| Alice | research.pdf | DOWNLOAD | SUCCESS | |
| Alice | research.pdf | DOWNLOAD | DENIED | DOWNLOAD_ALREADY_USED |
| Alice | research.pdf | DOWNLOAD | DENIED | DOWNLOAD_EXPIRED |

---

# Manual Cloudflare demonstration plan

Nothing below is simulated. Each step says what you do in Cloudflare and where the application meets it. Steps marked **needs integration code** only work after you implement the matching piece from [CLOUDFLARE_INTEGRATION.md](CLOUDFLARE_INTEGRATION.md).

## R2
| Step | You do | Application side |
|---|---|---|
| Create bucket | Create a private bucket in the dashboard | Set `R2_BUCKET_NAME` |
| Upload object | Upload through the application UI (so a database record exists) | **Needs integration code:** `R2StorageProvider`, with `STORAGE_PROVIDER=r2` |
| View object | Open the bucket in the dashboard; the object key is `objects/<uuid>` (file names are only in MongoDB) | none |
| Retrieve through the application | Download the file as Alice in the UI | Download flow: authorization → request → retrieval from R2 |
| Show it is private | Try to fetch the object URL directly | Not publicly reachable; only the download flow serves bytes |

Until the provider exists, the same demo runs against the local development storage folder, which the UI and `/api/health` label as `local-dev`. Do not present that as R2.

## Workers
| Step | You do | Application side |
|---|---|---|
| Create Worker | Create and deploy a Worker on the application's hostname | none |
| Receive request | Show it receiving `/api/*` requests | Public endpoint to demo with: `GET /api/health` |
| Validate request | Worker checks the Access JWT (and, for downloads, the signed link and expiry) | **Needs integration code:** Worker project, `cloudflare-worker` mechanism in `DownloadService` |
| Forward / process | Worker forwards to the application, or streams the object from R2 | Endpoints to show: `GET /api/me`, `POST /api/files/:id/download-request` |

## Access
| Step | You do | Application side |
|---|---|---|
| Create application | Self-hosted Access application for the hostname | Note the AUD tag and team domain |
| Configure identity provider | Add one-time PIN or your SSO | none |
| Create access policy | Allow the demo users' emails | none |
| Authenticate user | Open the site; sign in at the Access page | **Needs integration code:** `IdentityService.extractFromCloudflareAccess`; set `CLOUDFLARE_ACCESS_ENABLED=true` and turn dev identity off |
| Pass identity to application | After sign-in, open **Settings** (user) or **Administration → Settings** | `GET /api/me` shows `identitySource: "cloudflare-access"`; an email without an application user gets `403 NOT_PROVISIONED` |

The demo users' emails in the seed (`alice@example.com` …) must be changed to the emails you sign in with, through **Administration → Users**, or create an administrator with `node scripts/create-admin.js "Name" you@example.com`.

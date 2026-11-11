# ZeroTrustFiles — Frontend (Phases 3–4: user application + admin dashboard)

React + Vite + Tailwind CSS (v3). Talks to the Express backend over REST.

## Run locally
```bash
cp .env.example .env
npm install
npm run dev            # http://localhost:5173  (Vite proxies /api -> http://localhost:4000)
```
Start the backend first (`npm run seed && npm run dev` in `../backend`). Click **Sign In** and choose Alice, Bob or Charlie.

## Screens
Landing, development sign-in, Dashboard, My Files (folders, breadcrumbs, back, create, rename, delete, upload, download),
Shared With Me, Recent Files, File Details, Manage Access, Activity, Settings.

Admin dashboard (`/admin`, admin role only, separate dark layout): Overview, Users, Groups, Files, Permissions, Access Logs (filters + paging),
Security Events, Settings. Sign in as Charlie to see it; non-admins get an access-denied screen and the backend refuses and records the API calls.

## Rules the UI follows
- The UI never decides access. Buttons appear only for actions the backend reports in each item's `permissions`, and the backend re-checks every request.
- Denied, missing and expired cases use the product wording ("Access Denied", "File Not Found", "Download Expired").
- Downloads are two steps: request (authorization) then redeem. Development mechanism only; not Cloudflare-secured.

## Cloudflare integration points (not implemented, not faked)
| Where | What changes in production |
|---|---|
| `src/services/api.js` | No identity header is sent; the Cloudflare Access session cookie travels with `credentials: 'include'` |
| `src/context/AuthContext.jsx` | `logout` redirects to `VITE_LOGOUT_URL` (your Access logout URL) |
| `src/services/devIdentity.js`, `src/pages/DevSignIn.jsx` | Development-only identity switcher. Set `VITE_DEV_IDENTITY=false` and it is inert |

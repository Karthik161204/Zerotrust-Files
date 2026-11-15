# Database design

MongoDB, accessed through Mongoose. IDs are ObjectIds. Relationships are by reference; permissions are never embedded in files or folders.

```text
users ──< userGroups >── groups
users ──< folders ──< files        (folders.parentId → folders, files.folderId → folders)
permissions: (file | folder) × (user | group) → actions + effect
auditLogs, downloadRequests reference users and files
```

## Collections

### users
`name`, `email` (unique, lowercase; the join key to the external identity), `role` (`user`|`admin`), `status` (`active`|`suspended`), `createdAt`, `updatedAt`.
Application-level metadata only. Authentication belongs to the identity provider.

### groups
`name` (unique), `description`, timestamps. Example groups: Administrators, Research, Students, Faculty.

### userGroups
`userId`, `groupId`. Unique pair. A user can belong to many groups.

### folders
`name`, `parentId` (null = top level), `ownerId`, timestamps.
Unique name within a parent; top-level names are unique per owner.

### files
`name`, `folderId`, `ownerId`, `size`, `mimeType`, `extension`, `storageProvider` (`local-dev`|`r2`), `storageKey` (unique, random, never derived from the file name, never sent to the client), timestamps.
Only metadata. The bytes live behind `StorageProvider`.

### permissions
`resourceType` (`file`|`folder`), `resourceId`, `subjectType` (`user`|`group`), `subjectId`, `actions` (`READ`,`WRITE`,`DELETE`,`SHARE`), `effect` (`ALLOW`|`DENY`), `grantedBy`, timestamps.
Unique per (resource, subject, effect).

### auditLogs
`actorId`, `actorEmail`, `resourceType` (`file`|`folder`|`system`), `resourceId`, `resourceName`, `action`, `result` (`SUCCESS`|`DENIED`|`FAILED`), `reason`, `ip`, `metadata`, `createdAt`.
`actorEmail` and `resourceName` are deliberately copied so the trail stays readable after a file is deleted or a user is renamed. This is the only denormalized data.

### downloadRequests
`fileId`, `userId`, `tokenHash` (SHA-256; the token itself is never stored), `mechanism` (`dev-local`|`cloudflare-worker`), `status` (`PENDING`|`USED`|`EXPIRED`|`REVOKED`), `expiresAt`, `usedAt`, `createdAt`.

## How permissions are evaluated (`backend/utils/policy.js`)

For an action on a file or folder, the chain is: the target, its parent folder, that folder's parent, and so on.

1. Walk from the target upward. **The closest level that has a matching rule decides.**
2. Within one level: **explicit DENY** beats **ownership**, which beats **explicit ALLOW**.
3. A rule matches if it names the caller or one of the caller's groups, and includes the action.
4. Nothing matching anywhere means **DENY**.
5. Authentication and the admin role grant nothing by themselves.

Examples with the seed data:

| Caller | Action | Result | Why |
|---|---|---|---|
| Alice | READ `research.pdf` | ALLOW | Folder `Research` grants Alice and the Research group READ; inherited by the file |
| Alice | WRITE `research.pdf` | DENY | Only READ was granted |
| Bob | READ `research.pdf` | DENY | Nothing matches |
| Bob | READ `dbms.pdf` | ALLOW | `College` grants Bob and Students READ |
| Bob | READ `confidential-report.pdf` | DENY | Explicit file-level deny |
| Charlie | anything on seeded content | ALLOW | Owner |

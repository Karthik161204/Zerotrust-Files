import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { config, validateConfig } from '../config/env.js';
import { File } from '../models/File.js';
import { Folder } from '../models/Folder.js';
import { Group } from '../models/Group.js';
import { Permission } from '../models/Permission.js';
import { User } from '../models/User.js';
import { UserGroup } from '../models/UserGroup.js';
import { AuditLog } from '../models/AuditLog.js';
import { DownloadRequest } from '../models/DownloadRequest.js';
import { storageService } from '../services/StorageService.js';

if (config.env === 'production') {
  console.error('Refusing to seed in production.');
  process.exit(1);
}
validateConfig();

// Small valid one-page PDF so downloads open in a viewer. ASCII only.
function tinyPdf(label) {
  const text = `${label.replace(/[^A-Za-z0-9 ._-]/g, '')} - ZeroTrustFiles demo`;
  const stream = `BT /F1 14 Tf 20 70 Td (${text}) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 360 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

await connectDb();
await Promise.all([User, Group, UserGroup, Folder, File, Permission, AuditLog, DownloadRequest].map((m) => m.deleteMany({})));

// Users + groups
const [alice, bob, charlie] = await User.create([
  { name: 'Alice', email: 'alice@example.com', role: 'user' },
  { name: 'Bob', email: 'bob@example.com', role: 'user' },
  { name: 'Charlie', email: 'charlie@example.com', role: 'admin' },
]);
const [administrators, research, students, faculty] = await Group.create([
  { name: 'Administrators', description: 'Application administrators' },
  { name: 'Research', description: 'Research team' },
  { name: 'Students', description: 'Enrolled students' },
  { name: 'Faculty', description: 'Teaching staff' },
]);
await UserGroup.create([
  { userId: alice._id, groupId: research._id },
  { userId: bob._id, groupId: students._id },
  { userId: charlie._id, groupId: administrators._id },
]);

// Folders (owned by Charlie, so Alice and Bob receive access only through explicit grants)
const [fResearch, fCollege, fAdmin] = await Folder.create([
  { name: 'Research', parentId: null, ownerId: charlie._id },
  { name: 'College', parentId: null, ownerId: charlie._id },
  { name: 'Admin', parentId: null, ownerId: charlie._id },
]);

// Files (bytes go through StorageService -> active provider)
async function addFile(name, folder) {
  const body = tinyPdf(name);
  const { key, size, provider } = await storageService.uploadFile(body, { contentType: 'application/pdf' });
  return File.create({
    name, folderId: folder._id, ownerId: charlie._id, size,
    mimeType: 'application/pdf', extension: 'pdf', storageProvider: provider, storageKey: key,
  });
}
const researchPdf = await addFile('research.pdf', fResearch);
const confidential = await addFile('confidential-report.pdf', fResearch);
await addFile('dbms.pdf', fCollege);
await addFile('operating-systems.pdf', fCollege);
await addFile('admin-report.pdf', fAdmin);

// Permissions
const grant = (resourceType, resource, subjectType, subject, actions, effect = 'ALLOW') => ({
  resourceType, resourceId: resource._id, subjectType, subjectId: subject._id, actions, effect, grantedBy: charlie._id,
});
await Permission.create([
  // Alice -> Research -> READ  (user level) ; Research group -> Research folder -> READ (group level)
  grant('folder', fResearch, 'user', alice, ['READ']),
  grant('folder', fResearch, 'group', research, ['READ']),
  // Bob -> College -> READ ; Students group -> College -> READ
  grant('folder', fCollege, 'user', bob, ['READ']),
  grant('folder', fCollege, 'group', students, ['READ']),
  // Charlie / Administrators -> everything -> READ, WRITE
  grant('folder', fResearch, 'group', administrators, ['READ', 'WRITE']),
  grant('folder', fCollege, 'group', administrators, ['READ', 'WRITE']),
  grant('folder', fAdmin, 'group', administrators, ['READ', 'WRITE']),
  // File-level: confidential-report.pdf -> Alice READ, Bob DENY
  grant('file', confidential, 'user', alice, ['READ']),
  grant('file', confidential, 'user', bob, ['READ', 'DELETE', 'SHARE', 'WRITE'], 'DENY'),
]);

console.log('Seeded: 3 users, 4 groups, 3 folders, 5 files, permissions.');
console.log('Dev identities: alice@example.com, bob@example.com, charlie@example.com');
await mongoose.disconnect();

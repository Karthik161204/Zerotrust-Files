// Runs your five demo scenarios against a RUNNING, SEEDED backend using the development identity header.
//   npm run demo
// For Scenario 5 start the backend with DOWNLOAD_TTL_SECONDS=2 (otherwise it is skipped).
const base = process.env.API_URL || 'http://localhost:4000/api';
const ALICE = 'alice@example.com';
const BOB = 'bob@example.com';
const CHARLIE = 'charlie@example.com';

async function call(email, path, { method = 'GET', body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'X-Dev-User-Email': email, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  return { status: res.status, res, body: isJson ? await res.json() : null };
}

let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};
const skip = (name, why) => console.log(`SKIP  ${name} — ${why}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  // ---- Scenario 1: Alice can reach Research, not Admin
  const alice = await call(ALICE, '/folders');
  const aliceNames = (alice.body?.folders ?? []).map((f) => f.name);
  check('Scenario 1: Alice sees Research', aliceNames.includes('Research'), aliceNames.join(', '));
  check('Scenario 1: Alice does not see Admin', !aliceNames.includes('Admin'));

  // ---- Scenario 2: Bob can reach College, not Research
  const bob = await call(BOB, '/folders');
  const bobNames = (bob.body?.folders ?? []).map((f) => f.name);
  check('Scenario 2: Bob sees College', bobNames.includes('College'), bobNames.join(', '));
  check('Scenario 2: Bob does not see Research', !bobNames.includes('Research'));

  // Find research.pdf (Charlie owns the seeded content)
  const roots = await call(CHARLIE, '/folders');
  const researchFolder = roots.body?.folders?.find((f) => f.name === 'Research');
  const listing = researchFolder ? await call(CHARLIE, `/folders/${researchFolder.id}`) : null;
  const researchPdf = listing?.body?.files?.find((f) => f.name === 'research.pdf');
  if (!researchPdf) throw new Error('Could not find Research/research.pdf. Did you run "npm run seed"?');

  // ---- Scenario 3: Bob requests a Research file -> 403 + DENIED audit record
  const denied = await call(BOB, `/files/${researchPdf.id}/download-request`, { method: 'POST' });
  check('Scenario 3: Bob gets 403', denied.status === 403, `status ${denied.status}`);
  const logs3 = await call(CHARLIE, '/admin/logs?user=bob%40example.com&resource=research.pdf&action=DOWNLOAD&result=DENIED');
  check('Scenario 3: audit shows Bob / research.pdf / DOWNLOAD / DENIED', (logs3.body?.items?.length ?? 0) > 0);

  // ---- Scenario 4: Alice downloads (identity -> permission -> request -> retrieval)
  const issued = await call(ALICE, `/files/${researchPdf.id}/download-request`, { method: 'POST' });
  check('Scenario 4: Alice gets a download request', issued.status === 201, `status ${issued.status}`);
  const redeemPath = issued.body?.downloadUrl?.replace(/^\/api/, '');
  const fetched = redeemPath ? await call(ALICE, redeemPath) : { status: 0 };
  const head = fetched.res ? Buffer.from(await fetched.res.arrayBuffer()).subarray(0, 4).toString('latin1') : '';
  check('Scenario 4: Alice retrieves the file', fetched.status === 200 && head === '%PDF', `status ${fetched.status}`);
  const reuse = redeemPath ? await call(ALICE, redeemPath) : { status: 0 };
  check('Scenario 4: the same request cannot be used twice', reuse.status === 403 && reuse.body?.error?.code === 'DOWNLOAD_ALREADY_USED');

  // ---- Scenario 5: expired download request -> 403 Download Expired + audit record
  const second = await call(ALICE, `/files/${researchPdf.id}/download-request`, { method: 'POST' });
  const ttl = second.body?.expiresInSeconds ?? 60;
  if (ttl > 10) {
    skip('Scenario 5: expired download', `lifetime is ${ttl}s; restart the backend with DOWNLOAD_TTL_SECONDS=2`);
  } else {
    await sleep((ttl + 1) * 1000);
    const expired = await call(ALICE, second.body.downloadUrl.replace(/^\/api/, ''));
    check('Scenario 5: expired request returns 403 DOWNLOAD_EXPIRED', expired.status === 403 && expired.body?.error?.code === 'DOWNLOAD_EXPIRED', `status ${expired.status}`);
    const logs5 = await call(CHARLIE, '/admin/logs?user=alice%40example.com&result=DENIED');
    check('Scenario 5: audit records the expired attempt', (logs5.body?.items ?? []).some((l) => l.reason === 'DOWNLOAD_EXPIRED'));
  }
} catch (err) {
  failures++;
  console.error(`ERROR ${err.message}`);
  if (err.cause) console.error(err.cause.message);
}

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);

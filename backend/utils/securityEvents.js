// Turns DENIED audit entries into security events. Pure: no database, easy to test.

export const EVENT_TYPES = {
  MULTIPLE_DENIED: { title: 'Multiple denied attempts', severity: 'high' },
  UNAUTHORIZED_ADMIN: { title: 'Unauthorized admin access attempt', severity: 'high' },
  UNAUTHORIZED_ACCESS: { title: 'Unauthorized file access', severity: 'medium' },
  INVALID_REQUEST: { title: 'Invalid resource request', severity: 'medium' },
  EXPIRED_DOWNLOAD: { title: 'Expired download request', severity: 'low' },
};

const BY_REASON = {
  NOT_ADMIN: 'UNAUTHORIZED_ADMIN',
  NO_MATCHING_GRANT: 'UNAUTHORIZED_ACCESS',
  EXPLICIT_DENY: 'UNAUTHORIZED_ACCESS',
  CANNOT_GRANT_UNHELD_ACTION: 'UNAUTHORIZED_ACCESS',
  DOWNLOAD_EXPIRED: 'EXPIRED_DOWNLOAD',
  DOWNLOAD_ALREADY_USED: 'EXPIRED_DOWNLOAD',
  DOWNLOAD_REVOKED: 'EXPIRED_DOWNLOAD',
  INVALID_DOWNLOAD_TOKEN: 'INVALID_REQUEST',
  DOWNLOAD_USER_MISMATCH: 'INVALID_REQUEST',
};

const toEvent = (type, fields) => ({ type, title: EVENT_TYPES[type].title, severity: EVENT_TYPES[type].severity, ...fields });

/** One DENIED audit entry -> one security event (null if the entry is not a denial). */
export function classify(entry) {
  if (entry.result !== 'DENIED') return null;
  const type = BY_REASON[entry.reason] || 'UNAUTHORIZED_ACCESS';
  return toEvent(type, {
    id: String(entry._id ?? entry.id),
    at: entry.createdAt,
    actorEmail: entry.actorEmail ?? null,
    resourceName: entry.resourceName || '',
    action: entry.action,
    reason: entry.reason || '',
    count: 1,
  });
}

/**
 * Several denials by the same user in a short window. Greedy sliding window per actor:
 * each burst is reported once, at the time of its last denial.
 */
export function detectBursts(entries, { threshold = 3, windowMs = 15 * 60 * 1000 } = {}) {
  const byActor = new Map();
  for (const e of entries) {
    if (e.result !== 'DENIED' || !e.actorEmail) continue;
    if (!byActor.has(e.actorEmail)) byActor.set(e.actorEmail, []);
    byActor.get(e.actorEmail).push(new Date(e.createdAt).getTime());
  }

  const events = [];
  for (const [actorEmail, times] of byActor) {
    times.sort((a, b) => a - b);
    let start = 0;
    while (start < times.length) {
      let end = start;
      while (end + 1 < times.length && times[end + 1] - times[start] <= windowMs) end++;
      const count = end - start + 1;
      if (count >= threshold) {
        events.push(toEvent('MULTIPLE_DENIED', {
          id: `burst:${actorEmail}:${times[end]}`,
          at: new Date(times[end]),
          actorEmail,
          resourceName: '',
          action: '',
          reason: '',
          count,
        }));
        start = end + 1;
      } else {
        start++;
      }
    }
  }
  return events;
}

export function buildEvents(deniedEntries, options) {
  return [...deniedEntries.map(classify).filter(Boolean), ...detectBursts(deniedEntries, options)]
    .sort((a, b) => new Date(b.at) - new Date(a.at));
}

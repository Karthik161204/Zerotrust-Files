/**
 * Fixed-window rate limiter, in memory. Pure and clock-injectable so it can be unit tested.
 * Per server instance only: behind several instances or Cloudflare, also limit at the edge.
 */
export function createRateLimiter({ windowMs, max, maxKeys = 10_000, now = () => Date.now() }) {
  const hits = new Map(); // key -> { count, resetAt }
  let lastSweep = now();

  const sweep = (t) => {
    for (const [key, entry] of hits) if (entry.resetAt <= t) hits.delete(key);
    lastSweep = t;
  };

  return {
    check(key) {
      const t = now();
      if (t - lastSweep >= windowMs || hits.size >= maxKeys) sweep(t);
      if (hits.size >= maxKeys && !hits.has(key)) hits.delete(hits.keys().next().value); // hard memory bound

      let entry = hits.get(key);
      if (!entry || entry.resetAt <= t) {
        entry = { count: 0, resetAt: t + windowMs };
        hits.set(key, entry);
      }
      entry.count += 1;
      return {
        allowed: entry.count <= max,
        remaining: Math.max(0, max - entry.count),
        retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - t) / 1000)),
      };
    },
    size: () => hits.size,
  };
}

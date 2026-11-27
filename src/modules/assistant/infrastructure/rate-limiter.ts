import type { AssistantRateLimiter } from '../application/ports';

/** Sliding-window rate limiter per IP/user to mitigate chat flooding & token exhaustion. */
export function makeSlidingRateLimiter(limit = 30, windowMs = 60_000): AssistantRateLimiter {
  const hits = new Map<string, number[]>();
  return {
    allow(key: string) {
      const now = Date.now();
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.set(key, recent);
      if (hits.size > 5000) {
        for (const [k, v] of hits) {
          if (v.every((t) => now - t >= windowMs)) hits.delete(k);
        }
      }
      return true;
    },
  };
}

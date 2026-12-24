/**
 * Sliding-window limiter. Memory by default; pass a Redis client to share the window across instances.
 * Rejected attempts are NOT recorded, so a blocked fan is unblocked as soon as old hits age out.
 */
export function createRateLimiter({ windowMs, max, redis = null, prefix = 'kb:rl:' }) {
  const mem = new Map();
  if (!redis) setInterval(() => {
    const now = Date.now();
    for (const [k, v] of mem) if (!v.length || now - v[v.length - 1] > windowMs) mem.delete(k);
  }, windowMs * 3).unref();

  return {
    /** @returns {Promise<{allowed:boolean, retryAfterMs:number}>} */
    async hit(key, now = Date.now()) {
      if (redis && redis.status === 'ready') {
        try {
          const k = prefix + key;
          const member = `${now}:${Math.random().toString(36).slice(2, 8)}`;
          const res = await redis.multi()
            .zremrangebyscore(k, 0, now - windowMs)
            .zadd(k, now, member)
            .zcard(k)
            .zrange(k, 0, 0, 'WITHSCORES')
            .pexpire(k, windowMs)
            .exec();
          const count = res[2][1];
          if (count > max) {
            await redis.zrem(k, member);
            const oldest = Number(res[3][1][1]);
            return { allowed: false, retryAfterMs: Math.max(oldest + windowMs - now, 1) };
          }
          return { allowed: true, retryAfterMs: 0 };
        } catch { /* fall through to memory */ }
      }
      const list = (mem.get(key) || []).filter((t) => now - t < windowMs);
      if (list.length >= max) {
        mem.set(key, list);
        return { allowed: false, retryAfterMs: Math.max(list[0] + windowMs - now, 1) };
      }
      list.push(now);
      mem.set(key, list);
      return { allowed: true, retryAfterMs: 0 };
    },
  };
}

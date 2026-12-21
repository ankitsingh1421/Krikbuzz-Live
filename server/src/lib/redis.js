import Redis from 'ioredis';

/** Returns { pub, sub, kv } clients or null when REDIS_URL is not set. */
export function createRedis(url) {
  if (!url) return null;
  const opts = { maxRetriesPerRequest: 2, enableReadyCheck: true };
  const make = () => {
    const c = new Redis(url, opts);
    c.on('error', (e) => console.error('[redis]', e.message));
    return c;
  };
  return { pub: make(), sub: make() };
}

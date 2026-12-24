import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from '../../src/lib/rateLimiter.js';

test('5 messages per 10 seconds, sliding window, per key', async () => {
  const rl = createRateLimiter({ windowMs: 10_000, max: 5 });
  const t0 = 1_000_000;
  for (let i = 0; i < 5; i += 1) assert.equal((await rl.hit('a', t0 + i * 100)).allowed, true);
  const blocked = await rl.hit('a', t0 + 600);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterMs > 9000 && blocked.retryAfterMs <= 10_000);
  assert.equal((await rl.hit('b', t0 + 600)).allowed, true); // other fan unaffected
  assert.equal((await rl.hit('a', t0 + 10_001)).allowed, true); // window slid
});

test('rejected attempts do not extend the block', async () => {
  const rl = createRateLimiter({ windowMs: 1000, max: 1 });
  assert.equal((await rl.hit('x', 0)).allowed, true);
  for (let t = 100; t < 900; t += 100) assert.equal((await rl.hit('x', t)).allowed, false);
  assert.equal((await rl.hit('x', 1001)).allowed, true);
});

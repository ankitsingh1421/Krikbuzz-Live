import test from 'node:test';
import assert from 'node:assert/strict';
import { createBudget } from '../../src/lib/llmBudget.js';

const clock = (t = 0) => ({ now: () => t, set: (v) => { t = v; } });

test('never allows more than rpm requests per minute once the burst is spent', () => {
  const c = clock();
  const b = createBudget({ rpm: 10, now: c.now });
  let allowed = 0;
  for (let s = 0; s < 120; s += 1) { c.set(s * 1000); if (b.tryAcquire(1)) allowed += 1; }
  assert.ok(allowed <= 10 + 20, `allowed ${allowed}`); // burst of 10 + refill of 10/min over 2 minutes
});

test('low-priority callers leave headroom for interactive ones', () => {
  const c = clock();
  const b = createBudget({ rpm: 10, now: c.now });
  while (b.tryAcquire(5)) { /* drain plain-ball commentary */ }
  assert.equal(b.tryAcquire(5), false);
  assert.equal(b.tryAcquire(1), true); // chat moderation / Ask still has tokens
});

test('a 429 pause blocks everything until it expires', () => {
  const c = clock();
  const b = createBudget({ rpm: 10, now: c.now });
  b.pause(60_000);
  assert.equal(b.tryAcquire(1), false);
  c.set(61_000);
  assert.equal(b.isPaused(), false);
});

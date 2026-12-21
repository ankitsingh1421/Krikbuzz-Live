import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { parse, HttpError } from '../../src/lib/http.js';

test('parse returns clean data and strips unknown keys (so "role" can never be injected)', () => {
  const schema = z.object({ email: z.string().email(), name: z.string().min(1) });
  assert.deepEqual(parse(schema, { email: 'a@b.co', name: 'A', role: 'admin' }), { email: 'a@b.co', name: 'A' });
});

test('parse throws a 400 HttpError with a readable message', () => {
  const schema = z.object({ email: z.string().email() });
  try { parse(schema, { email: 'nope' }); assert.fail('should throw'); } catch (e) {
    assert.ok(e instanceof HttpError);
    assert.equal(e.status, 400);
    assert.match(e.message, /email/);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('client scoreboard.js is an exact copy of the server one (run `npm run sync`)', () => {
  const a = fs.readFileSync(new URL('../../src/lib/scoreboard.js', import.meta.url), 'utf8');
  const b = fs.readFileSync(new URL('../../../client/src/lib/scoreboard.js', import.meta.url), 'utf8');
  assert.equal(a, b);
});

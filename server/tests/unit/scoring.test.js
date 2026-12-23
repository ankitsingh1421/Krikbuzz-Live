import test from 'node:test';
import assert from 'node:assert/strict';
import { bucketForRuns, scorePrediction, rankRows } from '../../src/lib/scoring.js';

test('bucket boundaries', () => {
  assert.equal(bucketForRuns(0), '0-5');
  assert.equal(bucketForRuns(5), '0-5');
  assert.equal(bucketForRuns(6), '6-10');
  assert.equal(bucketForRuns(10), '6-10');
  assert.equal(bucketForRuns(11), '11+');
  assert.equal(bucketForRuns(30), '11+');
});

test('10 for the right bucket, 3 for the next one, 0 otherwise', () => {
  assert.equal(scorePrediction('6-10', '6-10'), 10);
  assert.equal(scorePrediction('0-5', '6-10'), 3);
  assert.equal(scorePrediction('11+', '6-10'), 3);
  assert.equal(scorePrediction('0-5', '11+'), 0);
  assert.equal(scorePrediction('11+', '0-5'), 0);
});

test('ties share a rank', () => {
  const r = rankRows([{ points: 20 }, { points: 20 }, { points: 3 }]);
  assert.deepEqual(r.map((x) => x.rank), [1, 1, 3]);
});

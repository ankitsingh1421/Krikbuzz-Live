import test from 'node:test';
import assert from 'node:assert/strict';
import { templateCommentary, validateCommentary } from '../../src/lib/commentary.js';

const ball = { seq: 7, label: '0.4', batsman: 'Arjun Rane', bowler: 'Yash Bhosale', runs: 4, total: 4, extraType: null, extraRuns: 0, wicket: false, score: { runs: 12, wickets: 0 } };

test('template always produces a line from ball data', () => {
  assert.match(templateCommentary(ball), /Arjun Rane/);
  assert.match(templateCommentary({ ...ball, wicket: true, wicketType: 'bowled', runs: 0, total: 0 }), /OUT|Gone/);
});

test('LLM line is rejected when it contains a number not in the ball data', () => {
  assert.equal(validateCommentary('Arjun smashes his 50th boundary of the season!', ball), null);
  assert.ok(validateCommentary('FOUR! Arjun Rane finds the gap.', ball));
  assert.ok(validateCommentary('Four runs, taking the score to 12/0', ball));
});

test('multi-line output is reduced to its first line, empty output rejected', () => {
  assert.equal(validateCommentary('First line.\nSecond line.', ball), 'First line.');
  assert.equal(validateCommentary('   ', ball), null);
});

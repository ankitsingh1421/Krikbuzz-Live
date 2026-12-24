import test from 'node:test';
import assert from 'node:assert/strict';
import { answerFromFacts, numbersGrounded, REFUSAL } from '../../src/lib/ask.js';
import { inningsFacts, matchFacts } from '../../src/lib/facts.js';
import { inningsCtx } from '../../src/lib/teams.js';

const ctx = inningsCtx({ round: 1, innings: 1, oversPerInnings: 5 });
const [a, b] = ctx.battingOrder;
const bw = ctx.bowlingOrder[0];
const mk = (i, o) => ({ seq: i, over: 1, ballInOver: i, label: `0.${i}`, legal: true, batsman: a, nonStriker: b, bowler: bw, runs: 0, extraType: null, extraRuns: 0, total: 0, wicket: false, wicketType: null, ...o });
const balls = [mk(1, { runs: 6, total: 6 }), mk(2, { runs: 4, total: 4 }), mk(3, { wicket: true, wicketType: 'bowled' })];
const facts = matchFacts({ title: 't', state: { round: 1, oversPerInnings: 5, lastResult: null }, innings: [inningsFacts(balls, ctx, 1)] });

test('top scorer is computed from stored balls', () => {
  const r = answerFromFacts('Who is the top scorer?', facts);
  assert.match(r.answer, new RegExp(a));
  assert.match(r.answer, /10 off 3 balls/);
  assert.equal(r.grounded, true);
});

test('current score and run rate use exact numbers', () => {
  assert.match(answerFromFacts("what's the score", facts).answer, /10\/1 after 0\.3 overs/);
  assert.match(answerFromFacts('what is the run rate?', facts).answer, /20/);
});

test('predictions, history and outside-data questions are refused', () => {
  for (const q of ['Who will win the match?', 'What is the weather tomorrow?', 'How many centuries in his career?']) {
    const r = answerFromFacts(q, facts);
    assert.equal(r.answer, REFUSAL, q);
    assert.equal(r.grounded, false);
  }
});

test('unknown questions return null so the caller can use LLM or refuse', () => {
  assert.equal(answerFromFacts('what colour is the stadium roof', facts), null);
});

test('number guard rejects invented numbers', () => {
  assert.equal(numbersGrounded('Arjun has 10 runs', facts), true);
  assert.equal(numbersGrounded('Arjun has 57 runs', facts), false);
});

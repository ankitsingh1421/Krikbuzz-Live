import test from 'node:test';
import assert from 'node:assert/strict';
import { computeScoreboard, runsInOver } from '../../src/lib/scoreboard.js';
import { generateDelivery } from '../../src/lib/engine.js';
import { inningsCtx } from '../../src/lib/teams.js';

const ctx = inningsCtx({ round: 1, innings: 1, oversPerInnings: 5 });
let seq = 0;
const ball = (o) => ({ seq: ++seq, over: 1, ballInOver: 1, legal: true, batsman: ctx.battingOrder[0], nonStriker: ctx.battingOrder[1],
  bowler: ctx.bowlingOrder[0], runs: 0, extraType: null, extraRuns: 0, total: 0, wicket: false, wicketType: null, ...o });

test('overs count legal balls only; wides and no-balls add runs but not balls', () => {
  const balls = [
    ball({ runs: 4, total: 4, ballInOver: 1 }),
    ball({ legal: false, extraType: 'wide', extraRuns: 1, total: 1, ballInOver: 1 }),
    ball({ legal: false, extraType: 'noball', extraRuns: 1, runs: 1, total: 2, ballInOver: 1 }),
    ball({ runs: 1, total: 1, ballInOver: 2 }),
  ];
  const sb = computeScoreboard(balls, ctx);
  assert.equal(sb.runs, 4 + 1 + 2 + 1);
  assert.equal(sb.legalBalls, 2);
  assert.equal(sb.overs, '0.2');
  assert.equal(sb.runRate, 24); // 8 runs off 2 legal balls = 24 per over
});

test('wicket is counted, batter is out, next batter walks in', () => {
  const sb = computeScoreboard([ball({ wicket: true, wicketType: 'bowled' })], ctx);
  assert.equal(sb.wickets, 1);
  assert.equal(sb.batters[0].out, true);
  assert.equal(sb.striker, ctx.battingOrder[2]);
  assert.equal(sb.bowlers[0].wickets, 1);
});

test('odd runs rotate the strike and the strike swaps at the end of an over', () => {
  const a = ctx.battingOrder[0], b = ctx.battingOrder[1];
  const one = computeScoreboard([ball({ runs: 1, total: 1 })], ctx);
  assert.equal(one.striker, b);
  const six = [];
  for (let i = 1; i <= 6; i += 1) six.push(ball({ ballInOver: i }));
  const over = computeScoreboard(six, ctx);
  assert.equal(over.striker, b); // 6 dots, then the ends change
  assert.equal(over.nonStriker, a);
  assert.equal(over.over, 2);
});

test('byes go to extras, not to the batter', () => {
  const sb = computeScoreboard([ball({ extraType: 'bye', extraRuns: 1, total: 1 })], ctx);
  assert.equal(sb.extras, 1);
  assert.equal(sb.batters[0].runs, 0);
  assert.equal(sb.bowlers[0].runs, 0);
});

test('a full simulated innings always satisfies the invariants', () => {
  for (let run = 0; run < 200; run += 1) {
    let s = 1 + run;
    const rng = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const balls = [];
    let sb = computeScoreboard(balls, ctx);
    while (!sb.complete) {
      const d = generateDelivery(rng, { over: sb.over, oversPerInnings: 5 });
      const bio = sb.ballInOver + (d.legal ? 1 : 0);
      balls.push({ seq: balls.length + 1, over: sb.over, ballInOver: bio, batsman: sb.striker, nonStriker: sb.nonStriker, bowler: sb.bowler, total: d.runs + d.extraRuns, ...d });
      sb = computeScoreboard(balls, ctx);
      assert.ok(balls.length < 400);
    }
    assert.ok(sb.wickets <= 10);
    assert.ok(sb.legalBalls <= 30);
    assert.equal(sb.runs, balls.reduce((t, x) => t + x.total, 0));
    assert.equal(sb.runs, sb.batters.reduce((t, x) => t + x.runs, 0) + sb.extras);
    assert.equal(balls.filter((x) => x.legal).length, sb.legalBalls);
    if (sb.wickets < 10) assert.equal(sb.legalBalls, 30);
  }
});

test('chase completes as soon as the target is reached', () => {
  const c2 = inningsCtx({ round: 1, innings: 2, oversPerInnings: 5, target: 5 });
  const sb = computeScoreboard([ball({ runs: 6, total: 6 })], c2);
  assert.equal(sb.complete, true);
  assert.equal(sb.need, 0);
});

test('runsInOver sums every run in the over including extras', () => {
  const balls = [ball({ total: 4, runs: 4 }), ball({ legal: false, extraType: 'wide', extraRuns: 1, total: 1 }), ball({ over: 2, total: 6, runs: 6 })];
  assert.equal(runsInOver(balls, 1), 5);
});

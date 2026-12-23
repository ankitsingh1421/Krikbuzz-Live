import test from 'node:test';
import assert from 'node:assert/strict';
import { FanConn } from '../../src/lib/fanConn.js';

const stored = (n) => Array.from({ length: n }, (_, i) => ({ seq: i + 1, runs: i }));
const makeConn = ({ since, store, delay = 0 }) => {
  const sent = [];
  const fan = new FanConn({
    since,
    batch: 3,
    send: (raw) => sent.push(JSON.parse(raw).seq),
    fetchSince: async (after, limit) => { if (delay) await new Promise((r) => setTimeout(r, delay)); return store.filter((b) => b.seq > after).slice(0, limit); },
    latestSeq: async () => store.length,
  });
  return { fan, sent };
};
const live = (fan, seq) => fan.deliverBall({ type: 'ball', seq }, JSON.stringify({ type: 'ball', seq }));
const settle = (fan) => fan.chain;

test('reconnect replays every missed ball in order, before live ones', async () => {
  const store = stored(10);
  const { fan, sent } = makeConn({ since: 4, store, delay: 5 });
  fan.start();
  store.push({ seq: 11 }); live(fan, 11); // live balls arrive DURING the replay
  store.push({ seq: 12 }); live(fan, 12);
  await settle(fan);
  assert.deepEqual(sent, [5, 6, 7, 8, 9, 10, 11, 12]);
});

test('duplicates between replay and live are dropped', async () => {
  const store = stored(6);
  const { fan, sent } = makeConn({ since: 2, store });
  fan.start();
  live(fan, 5); live(fan, 6); live(fan, 6);
  await settle(fan);
  assert.deepEqual(sent, [3, 4, 5, 6]);
});

test('a lost live message is back-filled from storage', async () => {
  const store = stored(3);
  const { fan, sent } = makeConn({ since: null, store });
  fan.start();
  await settle(fan);
  store.push({ seq: 4 }, { seq: 5 }, { seq: 6 });
  live(fan, 6); // 4 and 5 never arrived over pub/sub
  await settle(fan);
  assert.deepEqual(sent, [4, 5, 6]);
});

test('a fan connecting without since only gets new balls', async () => {
  const store = stored(5);
  const { fan, sent } = makeConn({ since: null, store });
  fan.start();
  await settle(fan);
  store.push({ seq: 6 }); live(fan, 6);
  await settle(fan);
  assert.deepEqual(sent, [6]);
});

// Contract tests against a RUNNING server:  BASE_URL=http://localhost:4000 npm run test:contract
// Admin tests need ADMIN_EMAIL / ADMIN_PASSWORD of the target server.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const BASE = process.env.BASE_URL || 'http://localhost:4000';
const WS = BASE.replace(/^http/, 'ws');
const ADMIN = { email: process.env.ADMIN_EMAIL || 'admin@krikbuzz.live', password: process.env.ADMIN_PASSWORD || 'ChangeMeAdmin123' };
const run = Date.now();

const api = async (path, { method = 'GET', body, token } = {}) => {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* empty */ }
  return { status: res.status, json, headers: res.headers };
};
const signup = async (tag) => {
  const r = await api('/api/auth/signup', { method: 'POST', body: { email: `${tag}-${run}@test.dev`, password: 'secret123', name: `Fan ${tag}` } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json;
};
const collect = (url, ms, onOpen) => new Promise((resolve, reject) => {
  const got = [];
  const ws = new WebSocket(url);
  ws.on('message', (d) => got.push(JSON.parse(d.toString())));
  ws.on('open', () => onOpen?.(ws));
  ws.on('error', reject);
  setTimeout(() => { ws.close(); resolve(got); }, ms);
});

test('health', async () => {
  const r = await api('/api/health');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { status: 'ok' });
});

test('auth: signup, duplicate, login, bad password, role cannot be self-assigned', async () => {
  const email = `auth-${run}@test.dev`;
  let r = await api('/api/auth/signup', { method: 'POST', body: { email, password: 'secret123', name: 'A', role: 'admin' } });
  assert.equal(r.status, 201);
  assert.equal(r.json.user.role, 'fan');
  assert.ok(r.json.token);
  r = await api('/api/auth/signup', { method: 'POST', body: { email, password: 'secret123', name: 'A' } });
  assert.equal(r.status, 409);
  r = await api('/api/auth/login', { method: 'POST', body: { email, password: 'secret123' } });
  assert.equal(r.status, 200);
  assert.ok(r.json.token);
  r = await api('/api/auth/login', { method: 'POST', body: { email, password: 'nope-nope' } });
  assert.equal(r.status, 401);
});

test('matches list and demo ball feed with increasing seq', async () => {
  const list = await api('/api/matches');
  assert.equal(list.status, 200);
  assert.ok(list.json.find((m) => m.id === 'demo'));
  const r = await api('/api/matches/demo/balls?since=0');
  assert.equal(r.status, 200);
  const seqs = r.json.balls.map((b) => b.seq);
  assert.ok(seqs.length > 0);
  assert.deepEqual(seqs, [...seqs].sort((a, b) => a - b));
  const last = seqs[seqs.length - 1];
  assert.deepEqual((await api(`/api/matches/demo/balls?since=${last}`)).json.balls.filter((b) => b.seq <= last), []);
});

test('realtime: a ball arrives at least every 3s, seq increasing', async () => {
  const msgs = (await collect(`${WS}/ws?matchId=demo`, 9000)).filter((m) => m.type === 'ball');
  assert.ok(msgs.length >= 3, `only ${msgs.length} balls in 9s`);
  for (let i = 1; i < msgs.length; i += 1) assert.equal(msgs[i].seq, msgs[i - 1].seq + 1);
});

test('reconnect: since=N replays every missed ball in order, before live ones', async () => {
  const { json } = await api('/api/matches/demo/balls?since=0');
  const tail = json.balls.slice(-6);
  const since = tail[0].seq - 1;
  const msgs = (await collect(`${WS}/ws?matchId=demo&since=${since}`, 1500)).filter((m) => m.type === 'ball');
  const seqs = msgs.map((m) => m.seq);
  assert.deepEqual(seqs.slice(0, tail.length), tail.map((b) => b.seq));
  for (let i = 1; i < seqs.length; i += 1) assert.equal(seqs[i], seqs[i - 1] + 1);
});

test('50 concurrent fans receive every ball within 1s', async () => {
  const lat = [];
  const sockets = await Promise.all(Array.from({ length: 50 }, () => new Promise((resolve) => {
    const ws = new WebSocket(`${WS}/ws?matchId=demo`);
    ws.on('message', (d) => { const m = JSON.parse(d.toString()); if (m.type === 'ball' && m.emittedAt) lat.push(Date.now() - m.emittedAt); });
    ws.on('open', () => resolve(ws));
  })));
  await new Promise((r) => setTimeout(r, 7000));
  sockets.forEach((s) => s.close());
  assert.ok(lat.length >= 50 * 2, `received ${lat.length}`);
  lat.sort((a, b) => a - b);
  assert.ok(lat[Math.floor(lat.length * 0.99)] < 1000, `p99 latency ${lat[Math.floor(lat.length * 0.99)]}ms (clock skew applies if remote)`);
});

test('predictions: validation, one per over, locked after start, leaderboard', async () => {
  const { token } = await signup('pred');
  assert.equal((await api('/api/matches/demo/predictions', { method: 'POST', body: { innings: 1, over: 1, bucket: '0-5' } })).status, 401);
  assert.equal((await api('/api/matches/demo/predictions', { method: 'POST', token, body: { innings: 1, over: 2, bucket: 'lots' } })).status, 400);
  const snap = (await api('/api/matches/demo')).json;
  const { innings, scoreboard, state } = { innings: snap.state.innings, scoreboard: snap.scoreboard, state: snap.state };
  const startedOver = scoreboard.overStarted ? scoreboard.over : scoreboard.over - 1;
  if (startedOver >= 1) {
    const locked = await api('/api/matches/demo/predictions', { method: 'POST', token, body: { innings, over: startedOver, bucket: '6-10' } });
    assert.equal(locked.status, 409);
  }
  const target = Math.max(scoreboard.over + (scoreboard.overStarted ? 1 : 0), 1);
  if (target <= state.oversPerInnings) {
    const ok = await api('/api/matches/demo/predictions', { method: 'POST', token, body: { innings, over: target, bucket: '6-10' } });
    assert.ok([201, 409].includes(ok.status), JSON.stringify(ok.json));
    if (ok.status === 201) {
      const dup = await api('/api/matches/demo/predictions', { method: 'POST', token, body: { innings, over: target, bucket: '0-5' } });
      assert.equal(dup.status, 409);
    }
  }
  const lb = await api('/api/matches/demo/leaderboard');
  assert.equal(lb.status, 200);
  assert.ok(Array.isArray(lb.json.leaderboard));
});

test('chat: needs auth, moderation blocks abuse with 422, rate limit 429 after 5/10s', async () => {
  assert.equal((await api('/api/matches/demo/chat', { method: 'POST', body: { text: 'hi' } })).status, 401);
  const { token } = await signup('chat');
  const ok = await api('/api/matches/demo/chat', { method: 'POST', token, body: { text: 'What a match!' } });
  assert.equal(ok.status, 201);
  const bad = await api('/api/matches/demo/chat', { method: 'POST', token, body: { text: 'you are a stupid idiot' } });
  assert.equal(bad.status, 422);
  const { token: t2 } = await signup('chat2');
  const statuses = [];
  for (let i = 0; i < 7; i += 1) statuses.push((await api('/api/matches/demo/chat', { method: 'POST', token: t2, body: { text: `msg ${i}` } })).status);
  assert.deepEqual(statuses.slice(0, 5), [201, 201, 201, 201, 201]);
  assert.equal(statuses[5], 429);
});

test('ask the match: grounded answers and refusals', async () => {
  const { token } = await signup('ask');
  const a = await api('/api/matches/demo/ask', { method: 'POST', token, body: { question: 'Who is the top scorer?' } });
  assert.equal(a.status, 200);
  assert.ok(typeof a.json.answer === 'string' && a.json.answer.length > 0);
  const r = await api('/api/matches/demo/ask', { method: 'POST', token, body: { question: 'Who will win the next World Cup?' } });
  assert.equal(r.status, 200);
  assert.equal(r.json.grounded, false);
});

test('simulate is admin only', async () => {
  assert.equal((await api('/api/matches/demo/simulate', { method: 'POST' })).status, 401);
  const { token } = await signup('sim');
  assert.equal((await api('/api/matches/demo/simulate', { method: 'POST', token })).status, 403);
  const login = await api('/api/auth/login', { method: 'POST', body: ADMIN });
  assert.equal(login.status, 200, 'admin login failed: set ADMIN_EMAIL/ADMIN_PASSWORD');
  assert.equal(login.json.user.role, 'admin');
  const r = await api('/api/matches/demo/simulate', { method: 'POST', token: login.json.token, body: { balls: 2 } });
  assert.equal(r.status, 200);
  assert.equal(r.json.bowled.length, 2);
});

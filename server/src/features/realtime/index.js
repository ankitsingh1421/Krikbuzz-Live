import { WebSocketServer } from 'ws';
import { Ball } from '../../models/Ball.js';
import { bus } from '../../lib/bus.js';
import { toWire } from '../../lib/wire.js';
import { FanConn } from '../../lib/fanConn.js';
import { MATCH_ID } from '../matches/runtime.js';

export const order = 20;

const channel = (matchId) => `kb:match:${matchId}`;
const MAX_BUFFERED = 1 << 20; // drop slow consumers instead of growing memory

export async function register({ server, app, config, redis, instanceId }) {
  const rooms = new Map(); // matchId -> Set<{ws, fan}>
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  let total = 0;

  const fetchSince = async (afterSeq, limit) =>
    (await Ball.find({ matchId: MATCH_ID, seq: { $gt: afterSeq } }).sort({ seq: 1 }).limit(limit).lean()).map(toWire);
  const latestSeq = async () => (await Ball.findOne({ matchId: MATCH_ID }).sort({ seq: -1 }).select('seq').lean())?.seq ?? 0;

  function fanOutLocal(matchId, msg, raw) {
    const room = rooms.get(matchId);
    if (!room) return;
    const isBall = msg.type === 'ball';
    for (const c of room) isBall ? c.fan.deliverBall(msg, raw) : c.fan.deliverOther(raw);
  }

  function publish(matchId, msg) {
    const raw = JSON.stringify(msg);
    if (redis && redis.pub.status === 'ready') {
      redis.pub.publish(channel(matchId), raw).catch(() => fanOutLocal(matchId, msg, raw));
    } else {
      fanOutLocal(matchId, msg, raw);
    }
  }

  if (redis) {
    await redis.sub.psubscribe('kb:match:*');
    redis.sub.on('pmessage', (_pattern, ch, raw) => {
      try {
        fanOutLocal(ch.slice('kb:match:'.length), JSON.parse(raw), raw);
      } catch { /* ignore malformed */ }
    });
  }

  bus.on('ball', (doc) => publish(doc.matchId, { type: 'ball', ...toWire(doc), emittedAt: Date.now() }));
  bus.on('broadcast', (matchId, msg) => publish(matchId, msg));

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname !== '/ws') return socket.destroy();
    const matchId = url.searchParams.get('matchId');
    const sinceRaw = url.searchParams.get('since');
    const since = sinceRaw === null || sinceRaw === '' ? null : Number(sinceRaw);
    const reject = (code, text) => {
      socket.write(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\n\r\n`);
      socket.destroy();
    };
    if (matchId !== MATCH_ID) return reject(404, 'Unknown match');
    if (since !== null && (!Number.isInteger(since) || since < 0)) return reject(400, 'Bad since');
    if (total >= config.maxWsConnections) return reject(503, 'Server full');
    wss.handleUpgrade(req, socket, head, (ws) => onConnection(ws, matchId, since));
  });

  function onConnection(ws, matchId, since) {
    total += 1;
    const fan = new FanConn({
      since,
      fetchSince,
      latestSeq,
      send: (raw) => {
        if (ws.readyState !== 1) return;
        if (ws.bufferedAmount > MAX_BUFFERED) return ws.terminate();
        ws.send(raw);
      },
    });
    const conn = { ws, fan };
    if (!rooms.has(matchId)) rooms.set(matchId, new Set());
    rooms.get(matchId).add(conn);
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', (data) => {
      // The protocol is server -> client only; answer app-level pings so clients can measure liveness.
      if (data.toString().includes('ping')) ws.send('{"type":"pong"}');
    });
    ws.on('close', () => {
      total -= 1;
      fan.close();
      rooms.get(matchId)?.delete(conn);
    });
    ws.on('error', () => ws.terminate());
    fan.start();
  }

  const heartbeat = setInterval(() => {
    for (const room of rooms.values()) {
      for (const { ws } of room) {
        if (!ws.isAlive) { ws.terminate(); continue; }
        ws.isAlive = false;
        ws.ping();
      }
    }
  }, 25_000);
  heartbeat.unref();

  app.get('/api/stats', (req, res) => res.json({ instance: instanceId, connections: total, redis: !!redis }));
}

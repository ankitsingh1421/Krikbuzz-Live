import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, wsBase } from './api.js';
import { computeScoreboard } from './scoreboard.js';

const CACHE = 'kb:snapshot';
const ID = 'demo';

/**
 * Everything live about the match in one hook:
 *  - loads a REST snapshot, then opens /ws?matchId&since=<lastSeq>
 *  - on any disconnect reconnects with backoff, sending the last seq it saw (server replays the gap in order)
 *  - dedupes by seq so replay + live can never double count a ball
 */
export function useMatch({ onWicket } = {}) {
  const [phase, setPhase] = useState('loading'); // loading | ready | error
  const [error, setError] = useState(null);
  const [offline, setOffline] = useState(false);
  const [conn, setConn] = useState('connecting'); // connecting | live | reconnecting
  const [snap, setSnap] = useState(null);
  const [balls, setBalls] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [chat, setChat] = useState([]);
  const [summaries, setSummaries] = useState([]);
  const [overResult, setOverResult] = useState(null);
  const lastSeq = useRef(0);
  const snapRef = useRef(null);
  const wicketCb = useRef(onWicket);
  wicketCb.current = onWicket;

  const refresh = useCallback(async () => {
    try {
      const s = await api(`/api/matches/${ID}`);
      snapRef.current = s;
      lastSeq.current = Math.max(lastSeq.current, s.lastSeq);
      setSnap(s);
      setBalls(s.balls);
      setOffline(false);
      setPhase('ready');
      try { localStorage.setItem(CACHE, JSON.stringify({ s, at: Date.now() })); } catch { /* quota */ }
    } catch (e) {
      let cached = null;
      try { cached = JSON.parse(localStorage.getItem(CACHE)); } catch { /* ignore */ }
      if (cached) { snapRef.current = cached.s; setSnap(cached.s); setBalls(cached.s.balls); setOffline(true); setPhase('ready'); }
      else { setError(e.message); setPhase('error'); }
    }
  }, []);

  // initial data
  useEffect(() => {
    refresh();
    api(`/api/matches/${ID}/leaderboard`).then((r) => setLeaderboard(r.leaderboard)).catch(() => {});
    api(`/api/matches/${ID}/chat`).then((r) => setChat(r.messages)).catch(() => {});
    api(`/api/matches/${ID}/summaries`).then((r) => setSummaries(r.summaries)).catch(() => {});
  }, [refresh]);

  // when showing a cached scorecard, keep trying to get back online
  useEffect(() => {
    if (!offline) return undefined;
    const t = setInterval(refresh, 8000);
    window.addEventListener('online', refresh);
    return () => { clearInterval(t); window.removeEventListener('online', refresh); };
  }, [offline, refresh]);

  // websocket with replay-on-reconnect
  useEffect(() => {
    if (phase !== 'ready' || offline) return undefined;
    let ws; let timer; let tries = 0; let stopped = false;

    const handle = (m) => {
      switch (m.type) {
        case 'ball': {
          if (m.seq <= lastSeq.current) return; // duplicate (replay overlapped live)
          lastSeq.current = m.seq;
          const cur = snapRef.current?.state;
          if (cur && (m.round !== cur.round || m.innings !== cur.innings)) { refresh(); return; }
          setBalls((b) => [...b, m]);
          if (m.wicket) wicketCb.current?.(m);
          break;
        }
        case 'commentary': setBalls((b) => b.map((x) => (x.seq === m.seq ? { ...x, commentary: m.text } : x))); break;
        case 'state': refresh(); break;
        case 'leaderboard': setLeaderboard(m.leaderboard); break;
        case 'over_result': setOverResult(m); break;
        case 'chat': setChat((c) => (c.some((x) => x.id === m.message.id) ? c : [...c.slice(-99), m.message])); break;
        case 'summary': setSummaries((s) => [m.summary, ...s.filter((x) => !(x.round === m.summary.round && x.innings === m.summary.innings))].slice(0, 4)); break;
        default:
      }
    };

    const connect = () => {
      setConn(tries ? 'reconnecting' : 'connecting');
      ws = new WebSocket(`${wsBase()}/ws?matchId=${ID}&since=${lastSeq.current}`);
      ws.onopen = () => { tries = 0; setConn('live'); };
      ws.onmessage = (e) => { try { handle(JSON.parse(e.data)); } catch { /* ignore */ } };
      ws.onclose = () => {
        if (stopped) return;
        setConn('reconnecting');
        timer = setTimeout(connect, Math.min(8000, 400 * 2 ** tries++) + Math.random() * 300);
      };
      ws.onerror = () => ws.close();
    };
    connect();
    const online = () => { if (ws && ws.readyState > 1) { clearTimeout(timer); connect(); } };
    window.addEventListener('online', online);
    return () => { stopped = true; clearTimeout(timer); window.removeEventListener('online', online); ws?.close(); };
  }, [phase, offline, refresh]);

  const sb = useMemo(() => (snap ? computeScoreboard(balls, snap.ctx) : null), [balls, snap]);
  return { phase, error, offline, conn, snap, balls, sb, leaderboard, chat, summaries, overResult, setChat, refresh };
}

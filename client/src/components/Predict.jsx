import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import Segmented from './Segmented.jsx';

const BUCKETS = ['0-5', '6-10', '11+'];

export default function Predict({ snap, sb, user, leaderboard, overResult, onLogin }) {
  const [mine, setMine] = useState([]);
  const [bucket, setBucket] = useState('6-10');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadMine = () => user && api('/api/matches/demo/predictions/mine').then((r) => setMine(r.predictions)).catch(() => {});
  useEffect(() => { loadMine(); }, [user, overResult]); // eslint-disable-line react-hooks/exhaustive-deps

  const { ctx, state } = snap;
  const nextOver = sb.overStarted ? sb.over + 1 : sb.over;
  const open = !sb.complete && nextOver <= ctx.oversPerInnings;
  const already = mine.find((p) => p.status === 'pending' && p.innings === state.innings && p.over === nextOver && p.round === state.round);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await api('/api/matches/demo/predictions', { method: 'POST', body: { innings: state.innings, over: nextOver, bucket } });
      setMsg({ ok: true, text: `Locked in for over ${nextOver}.` });
      loadMine();
    } catch (e2) {
      setMsg({ ok: false, text: e2.status === 409 ? (e2.data.error === 'already_predicted' ? 'You already predicted this over.' : 'That over has started. Predictions are closed.') : e2.message });
    } finally { setBusy(false); }
  }

  return (
    <section aria-label="Predictions" className="stack">
      <div className="card pad">
        <h2 className="title">Next over</h2>
        <p className="hint">How many runs will it bring? 10 points for the right range, 3 for the neighbouring one. Closes when the over starts.</p>
        {!open ? <p className="muted">No over is open right now. The next one opens in a moment.</p>
          : !user ? <p>Log in to predict over {nextOver}. <button className="link" onClick={onLogin}>Log in</button></p>
          : (
            <form onSubmit={submit}>
              <p className="label" id="pick-label">Over {nextOver}</p>
              <Segmented label="Runs in the over" value={bucket} options={BUCKETS.map((b) => [b, b])} onChange={setBucket} disabled={!!already || busy} />
              <button className="btn block" disabled={!!already || busy}>{already ? `Predicted ${already.bucket}` : busy ? 'Saving…' : 'Lock in'}</button>
              {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}
            </form>
          )}
        {overResult && <p className="result-line" role="status">Over {overResult.over} went for {overResult.runs} runs ({overResult.bucket}).</p>}
      </div>

      <h2 className="section">Leaderboard</h2>
      {leaderboard.length === 0 ? <p className="card empty">No scores yet. Predict an over to get on the board.</p> : (
        <table className="card lb">
          <caption className="sr-only">Prediction leaderboard</caption>
          <thead><tr><th scope="col">#</th><th scope="col">Fan</th><th scope="col" className="r">Right</th><th scope="col" className="r">Pts</th></tr></thead>
          <tbody>
            {leaderboard.slice(0, 10).map((r) => (
              <tr key={r.userId} className={user && r.userId === user.id ? 'me' : ''}>
                <td className="rank">{r.rank}</td><td>{r.name}</td><td className="r muted">{r.correct}/{r.predictions - r.pending}</td><td className="r strong">{r.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {mine.length > 0 && (
        <>
          <h2 className="section">Your picks</h2>
          <ul className="card rows">
            {mine.slice(0, 6).map((p, i) => (
              <li key={i}>
                <span>Inn {p.innings} · over {p.over}</span>
                <span><b>{p.bucket}</b> <span className="muted">{p.status === 'scored' ? `${p.actualRuns} runs · +${p.points}` : p.status === 'void' ? 'void' : 'waiting'}</span></span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

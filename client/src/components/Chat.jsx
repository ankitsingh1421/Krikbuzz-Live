import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';

export default function Chat({ chat, user, onLogin }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const log = useRef(null);
  useEffect(() => { const el = log.current; if (el) el.scrollTop = el.scrollHeight; }, [chat.length]);

  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setErr('');
    try { await api('/api/matches/demo/chat', { method: 'POST', body: { text } }); setText(''); }
    catch (e2) {
      setErr(e2.status === 429 ? `Too fast. Try again in ${Math.ceil((e2.data.retryAfterMs || 1000) / 1000)}s.`
        : e2.status === 422 ? 'Blocked by moderation. Keep it friendly.' : e2.message);
    } finally { setBusy(false); }
  }

  return (
    <section aria-label="Fan chat" className="card chat">
      <div className="log" ref={log} role="log" aria-live="polite" tabIndex={0} aria-label="Messages">
        {chat.length === 0 && <p className="muted center">Quiet in the stands. Say something about the last over.</p>}
        {chat.map((m, i) => {
          const mine = user && m.userId === user.id;
          const showName = !mine && chat[i - 1]?.userId !== m.userId;
          return (
            <div key={m.id} className={`msg ${mine ? 'mine' : ''}`}>
              {showName && <span className="by">{m.name}</span>}
              <p>{m.text}</p>
            </div>
          );
        })}
      </div>
      {user ? (
        <form onSubmit={send} className="composer">
          <label className="sr-only" htmlFor="chat-input">Message</label>
          <input id="chat-input" value={text} maxLength={280} onChange={(e) => setText(e.target.value)} placeholder="Message" autoComplete="off" />
          <button className="btn" disabled={busy || !text.trim()}>Send</button>
        </form>
      ) : <p className="pad">Log in to join the chat. <button className="link" onClick={onLogin}>Log in</button></p>}
      {err && <p className="error pad-x" role="alert">{err}</p>}
    </section>
  );
}

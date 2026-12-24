import { useRef, useState } from 'react';
import { api } from '../lib/api.js';

const EXAMPLES = ['Who is the top scorer?', 'What is the run rate?', 'What happened on the last ball?', 'Who has the most wickets?'];

export default function Ask() {
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speak, setSpeak] = useState(false);
  const rec = useRef(null);
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

  async function ask(question) {
    const text = (question ?? q).trim();
    if (!text) return;
    setBusy(true); setQ('');
    try {
      const r = await api('/api/matches/demo/ask', { method: 'POST', body: { question: text } });
      setItems((a) => [{ q: text, a: r.answer, grounded: r.grounded }, ...a]);
      if (speak && 'speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance(r.answer));
    } catch (e) { setItems((a) => [{ q: text, a: e.message, error: true }, ...a]); }
    finally { setBusy(false); }
  }

  function mic() {
    if (listening) { rec.current?.stop(); return; }
    const r = new SR();
    r.lang = 'en-IN'; r.interimResults = false;
    r.onresult = (e) => ask(e.results[0][0].transcript);
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r; setListening(true); r.start();
  }

  return (
    <section aria-label="Ask the match" className="stack">
      <div className="card pad">
        <h2 className="title">Ask the match</h2>
        <p className="hint">Answers come only from this match's recorded balls. If the data can't answer, it says so.</p>
        <form className="composer flat" onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <label className="sr-only" htmlFor="ask-input">Your question</label>
          <input id="ask-input" value={q} maxLength={300} onChange={(e) => setQ(e.target.value)} placeholder="Who is the top scorer?" autoComplete="off" />
          {SR && <button type="button" className="btn ghost" onClick={mic} aria-pressed={listening}>{listening ? 'Listening' : 'Voice'}</button>}
          <button className="btn" disabled={busy || !q.trim()}>{busy ? '…' : 'Ask'}</button>
        </form>
        <div className="pills">
          {EXAMPLES.map((x) => <button key={x} className="pill" onClick={() => ask(x)} disabled={busy}>{x}</button>)}
        </div>
        {'speechSynthesis' in window && (
          <label className="check"><input type="checkbox" checked={speak} onChange={(e) => setSpeak(e.target.checked)} /> Read answers aloud</label>
        )}
      </div>
      {items.length > 0 && (
        <ul className="card rows qa" aria-live="polite">
          {items.map((it, i) => (
            <li key={i}>
              <p className="q">{it.q}</p>
              <p className={it.error ? 'error' : it.grounded === false ? 'a refused' : 'a'}>{it.a}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

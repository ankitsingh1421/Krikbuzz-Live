import { useRef } from 'react';
import { Chip } from './Scoreboard.jsx';
import { chip } from '../lib/scoreboard.js';

export default function Feed({ balls, summaries }) {
  // Rows present on first render do not animate; only balls that arrive afterwards ease in.
  const base = useRef(balls.length ? balls[balls.length - 1].seq : 0);
  const list = [...balls].reverse();
  const s = summaries[0];
  return (
    <section aria-label="Ball by ball">
      {s && (
        <article className="card recap" aria-label="Innings summary">
          <p className="eyebrow"><span>Innings summary</span><span>{s.source === 'llm' ? 'AI recap' : 'Recap'}</span></p>
          <h3>{s.headline}</h3>
          <ul>{s.highlights.map((h, i) => <li key={i}>{h}</li>)}</ul>
        </article>
      )}
      <h2 className="section">Ball by ball</h2>
      {list.length === 0 ? (
        <p className="card empty">No balls yet this innings. The first delivery will show up here as it happens.</p>
      ) : (
        <ol className="card feed" aria-live="polite" aria-relevant="additions">
          {list.map((b) => (
            <li key={b.seq} className={`${b.wicket ? 'wkt' : ''} ${b.seq > base.current ? 'fresh' : ''}`}>
              <span className="lbl">{b.label}</span>
              <Chip c={chip(b)} />
              <div className="txt">
                <p className="who">{b.bowler} to {b.batsman}</p>
                <p className="line">{b.commentary || <span className="muted">…</span>}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

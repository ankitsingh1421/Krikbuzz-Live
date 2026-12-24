export function Chip({ c }) {
  const kind = c === 'W' ? 'wkt' : c === '4' ? 'four' : c === '6' ? 'six' : c === '0' ? 'dot' : /[a-z]/.test(c) ? 'extra' : 'run';
  return <span className={`chip ${kind}`}>{c === '0' ? '·' : c}</span>;
}

export default function Scoreboard({ snap, sb }) {
  const { ctx, state } = snap;
  const find = (n) => sb.batters.find((b) => b.name === n);
  const striker = sb.striker && find(sb.striker);
  const non = sb.nonStriker && find(sb.nonStriker);
  const chasing = state.innings === 2 && state.target != null;
  return (
    <section className="card board" aria-label="Scoreboard">
      <p className="eyebrow">
        <span>{ctx.battingTeam} v {ctx.bowlingTeam}</span>
        <span>{state.innings === 1 ? '1st innings' : '2nd innings'}</span>
      </p>

      <div className="score" role="status" aria-live="polite" aria-atomic="true">
        <span className="sr-only">{ctx.battingTeam} {sb.runs} for {sb.wickets} after {sb.overs} overs.</span>
        <span className="runs" aria-hidden="true">{sb.runs}<i>/</i>{sb.wickets}</span>
        <span className="overs" aria-hidden="true">{sb.overs}<small> / {ctx.oversPerInnings} ov</small></span>
      </div>

      <dl className="stats">
        <div><dt>Run rate</dt><dd>{sb.runRate.toFixed(2)}</dd></div>
        {chasing ? (
          <>
            <div><dt>Target</dt><dd>{state.target}</dd></div>
            <div><dt>Need</dt><dd>{sb.need} <small>off {sb.ballsLeft}</small></dd></div>
          </>
        ) : (
          <div><dt>Extras</dt><dd>{sb.extras}</dd></div>
        )}
      </dl>
      {state.innings === 2 && state.innings1 && (
        <p className="note">{state.innings1.team} {state.innings1.runs}/{state.innings1.wickets} ({state.innings1.overs} ov)</p>
      )}
      {state.lastResult && state.innings === 1 && sb.legalBalls === 0 && <p className="note">Last match: {state.lastResult.text}</p>}

      {!sb.complete && (
        <ul className="batters">
          {[striker, non].filter(Boolean).map((b, i) => (
            <li key={b.name}>
              <span className="nm">{b.name}{i === 0 && <span className="strike" aria-label="on strike">*</span>}</span>
              <span className="num">{b.runs} <small>({b.balls})</small></span>
            </li>
          ))}
          <li className="bowl"><span className="nm">{sb.bowler}</span><span className="num"><small>bowling</small></span></li>
        </ul>
      )}

      <div className="over" aria-label="This over">
        <span className="over-no">Over {Math.min(sb.over, ctx.oversPerInnings)}</span>
        <span className="over-chips">
          {sb.thisOver.length ? sb.thisOver.map((c, i) => <Chip key={i} c={c} />) : <span className="muted">Waiting for the next ball</span>}
        </span>
      </div>
    </section>
  );
}

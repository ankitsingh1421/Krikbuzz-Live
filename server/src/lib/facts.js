import { computeScoreboard, fmtOvers } from './scoreboard.js';

/** Plain-data facts for one innings. Both "Ask the match" and the innings summary are grounded on this. */
export function inningsFacts(balls, ctx, innings) {
  const sb = computeScoreboard(balls, ctx);
  const overRuns = {};
  for (const b of balls) overRuns[b.over] = (overRuns[b.over] || 0) + b.total;
  const last = balls[balls.length - 1] || null;
  return {
    innings,
    battingTeam: ctx.battingTeam,
    bowlingTeam: ctx.bowlingTeam,
    runs: sb.runs,
    wickets: sb.wickets,
    overs: sb.overs,
    runRate: sb.runRate,
    extras: sb.extras,
    fours: sb.fours,
    sixes: sb.sixes,
    complete: sb.complete,
    target: ctx.target,
    need: sb.need,
    ballsLeft: sb.ballsLeft,
    requiredRate: sb.requiredRate,
    striker: sb.complete ? null : sb.striker,
    nonStriker: sb.complete ? null : sb.nonStriker,
    bowler: sb.complete ? null : sb.bowler,
    batters: sb.batters.map(({ name, runs, balls: faced, fours, sixes, out, howOut }) => ({ name, runs, balls: faced, fours, sixes, out, howOut })),
    bowlers: sb.bowlers.map((b) => ({ name: b.name, overs: b.overs, runs: b.runs, wickets: b.wickets, economy: b.economy })),
    fallOfWickets: sb.fallOfWickets,
    overRuns: Object.entries(overRuns).map(([o, r]) => ({ over: Number(o), runs: r })),
    lastBall: last && {
      over: last.label, bowler: last.bowler, batsman: last.batsman, runs: last.runs, extraType: last.extraType,
      extraRuns: last.extraRuns, total: last.total, wicket: last.wicket, wicketType: last.wicketType,
    },
  };
}

export function matchFacts({ title, state, innings }) {
  return {
    match: { title, round: state.round, status: 'in progress', oversPerInnings: state.oversPerInnings, lastResult: state.lastResult?.text || null },
    innings,
  };
}

export { fmtOvers };

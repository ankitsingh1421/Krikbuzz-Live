// NOTE: this file is mirrored to client/src/lib/scoreboard.js (run `npm run sync` in /server).
// It is pure: the same balls always give the same scoreboard, on the server and in the browser.

const isBye = (t) => t === 'bye' || t === 'legbye';

export function chip(b) {
  if (b.wicket) return 'W';
  if (b.extraType === 'wide') return b.extraRuns > 1 ? `${b.extraRuns}wd` : 'wd';
  if (b.extraType === 'noball') return b.runs ? `${b.runs}nb` : 'nb';
  if (b.extraType === 'bye') return `${b.extraRuns}b`;
  if (b.extraType === 'legbye') return `${b.extraRuns}lb`;
  return String(b.runs);
}

export function fmtOvers(legalBalls) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

const r2 = (n) => Math.round(n * 100) / 100;

/**
 * Build the scoreboard from the stored deliveries of ONE innings.
 * Overs count legal balls only. Run rate = runs * 6 / legal balls.
 */
export function computeScoreboard(balls, ctx) {
  const { battingOrder, bowlingOrder, oversPerInnings, target = null } = ctx;
  const batters = new Map();
  const bowlers = new Map();
  const bat = (n) => {
    if (!batters.has(n)) batters.set(n, { name: n, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, howOut: null });
    return batters.get(n);
  };
  const bowl = (n) => {
    if (!bowlers.has(n)) bowlers.set(n, { name: n, legalBalls: 0, runs: 0, wickets: 0, wides: 0, noBalls: 0 });
    return bowlers.get(n);
  };

  let runs = 0, wickets = 0, legal = 0, extras = 0, fours = 0, sixes = 0;
  let striker = battingOrder[0];
  let nonStriker = battingOrder[1];
  let nextIn = 2;
  const fow = [];
  bat(striker);
  bat(nonStriker);

  for (const b of balls) {
    runs += b.total;
    extras += b.extraRuns;
    const batter = bat(b.batsman);
    if (b.extraType !== 'wide') batter.balls += 1;
    batter.runs += b.runs;
    if (b.runs === 4) { batter.fours += 1; fours += 1; }
    if (b.runs === 6) { batter.sixes += 1; sixes += 1; }

    const bw = bowl(b.bowler);
    bw.runs += b.total - (isBye(b.extraType) ? b.extraRuns : 0);
    if (b.legal) { bw.legalBalls += 1; legal += 1; }
    if (b.extraType === 'wide') bw.wides += b.extraRuns;
    if (b.extraType === 'noball') bw.noBalls += 1;

    if (b.wicket) {
      wickets += 1;
      batter.out = true;
      batter.howOut = b.wicketType === 'bowled' ? `b ${b.bowler}` : `${b.wicketType} b ${b.bowler}`;
      if (b.wicketType !== 'run out') bw.wickets += 1;
      fow.push({ wicket: wickets, score: runs, batsman: b.batsman, over: `${b.over - 1}.${b.ballInOver}` });
    }

    // Crease positions for the NEXT delivery
    const running = b.runs + (isBye(b.extraType) ? b.extraRuns : 0) + (b.extraType === 'wide' ? Math.max(b.extraRuns - 1, 0) : 0);
    if (running % 2 === 1) [striker, nonStriker] = [nonStriker, striker];
    if (b.wicket) {
      striker = nextIn < battingOrder.length ? battingOrder[nextIn++] : null;
      if (striker) bat(striker);
    }
    if (b.legal && legal % 6 === 0) [striker, nonStriker] = [nonStriker, striker];
  }

  const complete = wickets >= 10 || legal >= oversPerInnings * 6 || (target != null && runs >= target);
  const over = Math.floor(legal / 6) + 1; // over the next delivery belongs to
  const overBalls = balls.filter((b) => b.over === over);
  const ballsLeft = oversPerInnings * 6 - legal;

  return {
    runs,
    wickets,
    legalBalls: legal,
    overs: fmtOvers(legal),
    runRate: legal ? r2((runs * 6) / legal) : 0,
    extras,
    fours,
    sixes,
    complete,
    striker,
    nonStriker,
    over,
    ballInOver: legal % 6,
    overStarted: overBalls.length > 0,
    bowler: bowlingOrder[(over - 1) % bowlingOrder.length],
    thisOver: overBalls.map(chip),
    recent: balls.slice(-12).map(chip),
    batters: [...batters.values()],
    yetToBat: battingOrder.slice(nextIn),
    bowlers: [...bowlers.values()].map((x) => ({
      ...x,
      overs: fmtOvers(x.legalBalls),
      economy: x.legalBalls ? r2((x.runs * 6) / x.legalBalls) : 0,
    })),
    fallOfWickets: fow,
    target,
    need: target != null ? Math.max(target - runs, 0) : null,
    ballsLeft: target != null ? Math.max(ballsLeft, 0) : null,
    requiredRate: target != null && ballsLeft > 0 ? r2((Math.max(target - runs, 0) * 6) / ballsLeft) : null,
  };
}

export function runsInOver(balls, over) {
  return balls.filter((b) => b.over === over).reduce((s, b) => s + b.total, 0);
}

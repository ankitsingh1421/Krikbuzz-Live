/** The public shape of a ball, used by REST and WebSocket (live and replay). */
export function toWire(b) {
  return {
    matchId: b.matchId,
    seq: b.seq,
    round: b.round,
    innings: b.innings,
    over: b.over,
    ballInOver: b.ballInOver,
    label: b.label,
    legal: b.legal,
    batsman: b.batsman,
    nonStriker: b.nonStriker,
    bowler: b.bowler,
    runs: b.runs,
    extraType: b.extraType || null,
    extraRuns: b.extraRuns || 0,
    total: b.total,
    wicket: !!b.wicket,
    wicketType: b.wicketType || null,
    score: b.score,
    commentary: b.commentary || null,
    ts: new Date(b.createdAt).getTime(),
  };
}

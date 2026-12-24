// Commentary is generated from the ball record ONLY. The template is the always-available fallback.

export function factsOf(b) {
  return {
    over: b.label, bowler: b.bowler, batsman: b.batsman, runsOffBat: b.runs,
    extra: b.extraType ? { type: b.extraType, runs: b.extraRuns } : null,
    totalRunsOnBall: b.total, wicket: b.wicket ? { how: b.wicketType, batsmanOut: b.batsman } : null,
    scoreAfterBall: b.score ? `${b.score.runs}/${b.score.wickets}` : null,
  };
}

export function templateCommentary(b) {
  const pick = (arr) => arr[Math.abs(b.seq || 0) % arr.length];
  const sc = b.score ? ` ${b.score.runs}/${b.score.wickets}.` : '';
  if (b.wicket) {
    return pick([
      `OUT! ${b.bowler} strikes, ${b.batsman} is ${b.wicketType === 'lbw' ? 'lbw' : b.wicketType}!${sc}`,
      `Gone! ${b.batsman} departs, ${b.wicketType}, and ${b.bowler} is delighted.${sc}`,
    ]);
  }
  if (b.extraType === 'wide') return `Wide from ${b.bowler}, drifting away from ${b.batsman}.${sc}`;
  if (b.extraType === 'noball') return b.runs ? `No-ball from ${b.bowler}, and ${b.batsman} picks up ${b.runs} off the bat.${sc}` : `No-ball from ${b.bowler}, an extra run for the batting side.${sc}`;
  if (b.extraType === 'bye') return `Beats everyone, a bye is taken.${sc}`;
  if (b.extraType === 'legbye') return `Off the pads, a leg bye is taken.${sc}`;
  switch (b.runs) {
    case 6: return pick([`SIX! ${b.batsman} launches ${b.bowler} into the stands!${sc}`, `Massive hit from ${b.batsman}, that's a maximum!${sc}`]);
    case 4: return pick([`FOUR! ${b.batsman} finds the gap off ${b.bowler}.${sc}`, `Cracked away by ${b.batsman}, races to the boundary.${sc}`]);
    case 0: return pick([`Dot ball. ${b.bowler} keeps ${b.batsman} quiet.${sc}`, `${b.batsman} defends solidly, no run.${sc}`]);
    case 1: return `${b.batsman} nudges it for a single off ${b.bowler}.${sc}`;
    case 2: return `Pushed into the gap, ${b.batsman} comes back for two.${sc}`;
    default: return `${b.batsman} works it away for ${b.runs}.${sc}`;
  }
}

/**
 * Anti-hallucination guard for LLM output: one line, short, and every digit sequence in it
 * must already exist in the ball's own facts. Anything else is rejected and the template is used.
 */
export function validateCommentary(text, b) {
  if (typeof text !== 'string') return null;
  const line = text.split('\n').map((s) => s.trim()).find(Boolean);
  if (!line) return null;
  const t = line.replace(/^["'`]+|["'`]+$/g, '').trim();
  if (!t || t.length > 200) return null;
  const allowed = new Set(JSON.stringify(factsOf(b)).match(/\d+/g) || []);
  const used = t.match(/\d+/g) || [];
  if (used.some((n) => !allowed.has(n))) return null;
  return t;
}

export const COMMENTARY_SYSTEM = `You are a lively cricket commentator. Write ONE line (max 22 words) about the delivery described in the JSON.
Use ONLY facts present in the JSON. Do not invent players, numbers, statistics, records or match context.
No hashtags, no quotation marks, no line breaks.`;

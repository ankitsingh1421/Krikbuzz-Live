// Innings summary with exactly 3 highlights. Rules build them from facts; the LLM may only reword them.

export function ruleHighlights(f) {
  const out = [];
  const batters = f.batters.filter((b) => b.balls > 0).sort((a, b) => b.runs - a.runs);
  const top = batters[0];
  if (top) out.push(`${top.name} top-scored with ${top.runs} off ${top.balls} balls${top.fours || top.sixes ? ` (${top.fours} fours, ${top.sixes} sixes)` : ''}.`);

  const bowlers = [...f.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);
  const bw = bowlers[0];
  if (bw) out.push(bw.wickets > 0 ? `${bw.name} was the pick of the bowlers with ${bw.wickets} for ${bw.runs} in ${bw.overs} overs.` : `${bw.name} bowled the tightest spell, ${bw.runs} runs in ${bw.overs} overs.`);

  const big = [...f.overRuns].sort((a, b) => b.runs - a.runs)[0];
  if (out.length < 3 && big) out.push(`The biggest over was over ${big.over}, which went for ${big.runs} runs.`);
  if (out.length < 3) out.push(`${f.battingTeam} hit ${f.fours} fours and ${f.sixes} sixes, with ${f.extras} extras.`);
  while (out.length < 3) out.push(`${f.battingTeam} finished on ${f.runs}/${f.wickets}.`);
  return out.slice(0, 3);
}

export const headline = (f) => `${f.battingTeam} ${f.runs}/${f.wickets} in ${f.overs} overs`;

export const SUMMARY_SYSTEM = `You write a cricket innings recap. Input is JSON facts plus 3 draft highlights.
Return ONLY a JSON array of exactly 3 short strings (max 25 words each) that reword the drafts with a lively tone.
Use only names and numbers that appear in the input. No extra keys, no markdown.`;

export function parseHighlights(text, facts) {
  try {
    const arr = JSON.parse(String(text).replace(/```json|```/g, '').trim());
    if (!Array.isArray(arr) || arr.length !== 3 || arr.some((s) => typeof s !== 'string' || !s.trim() || s.length > 200)) return null;
    const allowed = new Set(JSON.stringify(facts).match(/\d+(?:\.\d+)?/g) || []);
    const ok = arr.every((s) => (s.match(/\d+(?:\.\d+)?/g) || []).every((n) => allowed.has(n)));
    return ok ? arr.map((s) => s.trim()) : null;
  } catch {
    return null;
  }
}

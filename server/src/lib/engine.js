// Pure delivery generator for the demo match. Inject `rng` to make it deterministic in tests.

const TABLE = [
  { w: 30, kind: 'runs', runs: 0 },
  { w: 30, kind: 'runs', runs: 1 },
  { w: 9, kind: 'runs', runs: 2 },
  { w: 1, kind: 'runs', runs: 3 },
  { w: 11, kind: 'runs', runs: 4 },
  { w: 6, kind: 'runs', runs: 6 },
  { w: 5, kind: 'wicket' },
  { w: 4, kind: 'wide' },
  { w: 2, kind: 'noball' },
  { w: 2, kind: 'legbye' },
  { w: 1, kind: 'bye' },
];
const WICKETS = [
  { w: 4, v: 'bowled' }, { w: 5, v: 'caught' }, { w: 2, v: 'lbw' }, { w: 1, v: 'stumped' },
];

export function pick(rng, table) {
  const total = table.reduce((s, o) => s + o.w, 0);
  let r = rng() * total;
  for (const o of table) {
    r -= o.w;
    if (r < 0) return o;
  }
  return table[table.length - 1];
}

export function generateDelivery(rng, { over, oversPerInnings }) {
  const death = over >= oversPerInnings - 1;
  const table = TABLE.map((o) => (death && (o.runs === 4 || o.runs === 6 || o.kind === 'wicket') ? { ...o, w: o.w * 1.4 } : o));
  const o = pick(rng, table);
  const base = { legal: true, runs: 0, extraType: null, extraRuns: 0, wicket: false, wicketType: null };
  switch (o.kind) {
    case 'runs': return { ...base, runs: o.runs };
    case 'wicket': return { ...base, wicket: true, wicketType: pick(rng, WICKETS).v };
    case 'wide': return { ...base, legal: false, extraType: 'wide', extraRuns: 1 };
    case 'noball': return { ...base, legal: false, extraType: 'noball', extraRuns: 1, runs: pick(rng, [{ w: 5, v: 0 }, { w: 3, v: 1 }, { w: 2, v: 4 }]).v };
    case 'legbye': return { ...base, extraType: 'legbye', extraRuns: 1 };
    default: return { ...base, extraType: 'bye', extraRuns: 1 };
  }
}

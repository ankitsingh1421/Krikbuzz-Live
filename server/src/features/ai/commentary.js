import { Ball } from '../../models/Ball.js';
import { bus } from '../../lib/bus.js';
import { config } from '../../config.js';
import { complete, llmAvailable } from '../../lib/llm.js';
import { COMMENTARY_SYSTEM, factsOf, templateCommentary, validateCommentary } from '../../lib/commentary.js';

const MAX_PARALLEL = 3;
const MAX_QUEUE = 12;
let running = 0;
const queue = [];

async function lineFor(ball) {
  if (!ball.__forceTemplate && config.llm.commentaryMode === 'llm' && llmAvailable()) {
    try {
      // Wickets and boundaries get priority on the request budget; plain balls only use spare capacity.
      const notable = ball.wicket || ball.runs >= 4;
      const out = await complete({ system: COMMENTARY_SYSTEM, user: JSON.stringify(factsOf(ball)), maxTokens: 60, temperature: 0.8, timeoutMs: 3500, minLeft: notable ? 3 : 5 });
      const ok = validateCommentary(out, ball);
      if (ok) return { text: ok, source: 'llm' };
    } catch { /* use the template */ }
  }
  return { text: templateCommentary(ball), source: 'template' };
}

async function work(ball) {
  const { text, source } = await lineFor(ball);
  await Ball.updateOne({ matchId: ball.matchId, seq: ball.seq }, { $set: { commentary: text, commentarySource: source } });
  bus.emit('broadcast', ball.matchId, { type: 'commentary', seq: ball.seq, text, source });
}

function pump() {
  while (running < MAX_PARALLEL && queue.length) {
    const b = queue.shift();
    running += 1;
    work(b).catch((e) => console.error('[commentary]', e.message)).finally(() => { running -= 1; pump(); });
  }
}

/** Never blocks the live feed: the ball is already broadcast before this runs. */
export function startCommentary() {
  bus.on('ball', (ball) => {
    if (queue.length >= MAX_QUEUE) {
      // Provider is slow: answer the oldest waiting ball with the template instead of growing the queue.
      const old = queue.shift();
      work({ ...old, __forceTemplate: true });
    }
    queue.push(ball);
    pump();
  });
}

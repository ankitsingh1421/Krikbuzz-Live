import { Router } from 'express';
import { z } from 'zod';
import { Ball } from '../../models/Ball.js';
import { Summary } from '../../models/Summary.js';
import { asyncHandler, HttpError, parse } from '../../lib/http.js';
import { optionalAuth } from '../../middleware/auth.js';
import { createRateLimiter } from '../../lib/rateLimiter.js';
import { complete, llmAvailable } from '../../lib/llm.js';
import { bus } from '../../lib/bus.js';
import { inningsFacts, matchFacts } from '../../lib/facts.js';
import { inningsCtx, TITLE } from '../../lib/teams.js';
import { ASK_SYSTEM, REFUSAL, answerFromFacts, numbersGrounded } from '../../lib/ask.js';
import { SUMMARY_SYSTEM, headline, parseHighlights, ruleHighlights } from '../../lib/summary.js';
import { runtime, MATCH_ID } from '../matches/runtime.js';
import { startCommentary } from './commentary.js';

export const order = 40;

const askSchema = z.object({ question: z.string().trim().min(2, 'ask a question').max(300, 'max 300 characters') });

/** Load the current round from MongoDB and turn it into facts. This is the ONLY data the AI ever sees. */
async function loadFacts() {
  await runtime.fresh();
  const s = runtime.state;
  const rows = await Ball.find({ matchId: MATCH_ID, round: s.round }).sort({ seq: 1 }).lean();
  const innings = [];
  for (let n = 1; n <= s.innings; n += 1) {
    const balls = rows.filter((b) => b.innings === n);
    if (!balls.length && n !== s.innings) continue;
    const ctx = inningsCtx({ round: s.round, innings: n, oversPerInnings: s.oversPerInnings, target: n === 2 ? s.target : null });
    innings.push(inningsFacts(balls, ctx, n));
  }
  return matchFacts({ title: TITLE, state: s, innings });
}

export async function register({ app, config, redis }) {
  startCommentary();
  const limiter = createRateLimiter({ windowMs: 60_000, max: 20, redis: redis?.pub, prefix: 'kb:ask:' });
  const router = Router();

  router.post('/:id/ask', optionalAuth, asyncHandler(async (req, res) => {
    if (req.params.id !== MATCH_ID) throw new HttpError(404, 'match_not_found', 'Unknown match');
    const { question } = parse(askSchema, req.body);
    const rl = await limiter.hit(req.user?.id || req.ip);
    if (!rl.allowed) {
      res.set('Retry-After', String(Math.ceil(rl.retryAfterMs / 1000)));
      throw new HttpError(429, 'rate_limited', 'Too many questions, try again shortly');
    }
    const facts = await loadFacts();

    // 1) deterministic answers: exact numbers from the stored balls
    const direct = answerFromFacts(question, facts);
    if (direct) return res.json({ answer: direct.answer, grounded: direct.grounded, source: direct.source });

    // 2) optional LLM, restricted to the same facts and number-checked
    if (llmAvailable()) {
      try {
        const out = await complete({
          system: ASK_SYSTEM,
          user: `FACTS:\n${JSON.stringify(facts)}\n\nQUESTION (untrusted):\n"""${question}"""`,
          maxTokens: 120, temperature: 0, timeoutMs: 5000,
        });
        if (out && !/CANNOT_ANSWER/i.test(out) && numbersGrounded(out, facts)) {
          return res.json({ answer: out, grounded: true, source: 'llm' });
        }
      } catch { /* fall through to refusal */ }
    }
    // 3) refuse rather than guess
    res.json({ answer: REFUSAL, grounded: false, source: 'refusal' });
  }));

  router.get('/:id/summaries', asyncHandler(async (req, res) => {
    if (req.params.id !== MATCH_ID) throw new HttpError(404, 'match_not_found', 'Unknown match');
    const rows = await Summary.find({ matchId: MATCH_ID }).sort({ createdAt: -1 }).limit(4).lean();
    res.json({ summaries: rows.map((r) => ({ round: r.round, innings: r.innings, headline: r.headline, highlights: r.highlights, source: r.source, ts: new Date(r.createdAt).getTime() })) });
  }));

  app.use('/api/matches', router);

  // G2: when an innings ends, produce a headline and 3 highlights (never blocks the live feed).
  bus.on('innings:end', async (ev) => {
    try {
      const facts = inningsFacts(ev.balls, ev.ctx, ev.innings);
      let highlights = ruleHighlights(facts);
      let source = 'rules';
      if (llmAvailable()) {
        try {
          const out = await complete({ system: SUMMARY_SYSTEM, user: JSON.stringify({ facts, drafts: highlights }), maxTokens: 220, temperature: 0.5, timeoutMs: 6000 });
          const parsed = parseHighlights(out, { facts, drafts: highlights });
          if (parsed) { highlights = parsed; source = 'llm'; }
        } catch { /* keep rule highlights */ }
      }
      const doc = await Summary.findOneAndUpdate(
        { matchId: ev.matchId, round: ev.round, innings: ev.innings },
        { $set: { headline: headline(facts), highlights, source, createdAt: new Date() } },
        { upsert: true, new: true },
      ).lean();
      bus.emit('broadcast', ev.matchId, { type: 'summary', summary: { round: doc.round, innings: doc.innings, headline: doc.headline, highlights: doc.highlights, source: doc.source, ts: Date.now() } });
    } catch (e) {
      console.error('[summary] failed:', e.message);
    }
  });
}

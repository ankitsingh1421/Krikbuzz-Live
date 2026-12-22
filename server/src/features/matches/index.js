import { Router } from 'express';
import { z } from 'zod';
import { Ball } from '../../models/Ball.js';
import { asyncHandler, HttpError, parse } from '../../lib/http.js';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { toWire } from '../../lib/wire.js';
import { runtime, MATCH_ID } from './runtime.js';

export const order = 10;

function assertMatch(id) {
  if (id !== MATCH_ID) throw new HttpError(404, 'match_not_found', `No match with id "${id}"`);
}

const ballsQuery = z.object({
  since: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(10000).default(5000),
});
const simulateBody = z.object({
  balls: z.coerce.number().int().min(1).max(60).default(1),
  action: z.enum(['bowl', 'reset']).default('bowl'),
});

export async function register({ app }) {
  await runtime.init();
  const router = Router();

  router.get('/', asyncHandler(async (req, res) => {
    await runtime.fresh();
    res.json([runtime.summary()]);
  }));

  router.get('/:id', asyncHandler(async (req, res) => {
    assertMatch(req.params.id);
    await runtime.fresh();
    res.json(runtime.snapshot());
  }));

  // Every ball after `since`, ascending. This is also what a reconnecting client falls back to.
  router.get('/:id/balls', asyncHandler(async (req, res) => {
    assertMatch(req.params.id);
    const { since, limit } = parse(ballsQuery, req.query);
    const balls = await Ball.find({ matchId: MATCH_ID, seq: { $gt: since } }).sort({ seq: 1 }).limit(limit).lean();
    res.json({ balls: balls.map(toWire) });
  }));

  // Admin only: bowl extra balls immediately, or start a fresh round.
  router.post('/:id/simulate', authenticate, requireRole('admin'), asyncHandler(async (req, res) => {
    assertMatch(req.params.id);
    const { balls, action } = parse(simulateBody, req.body);
    if (!runtime.leader) {
      throw new HttpError(409, 'not_simulator_instance', 'Send simulate requests to the simulator instance');
    }
    if (action === 'reset') {
      await runtime.reset();
      return res.json({ ok: true, state: runtime.publicState(), bowled: [] });
    }
    const bowled = [];
    for (let i = 0; i < balls; i += 1) bowled.push(toWire(await runtime.step()));
    res.json({ ok: true, bowled, state: runtime.publicState() });
  }));

  app.use('/api/matches', router);
}

import { Router } from 'express';
import { z } from 'zod';
import { Chat } from '../../models/Chat.js';
import { asyncHandler, HttpError, parse } from '../../lib/http.js';
import { authenticate } from '../../middleware/auth.js';
import { createRateLimiter } from '../../lib/rateLimiter.js';
import { moderate } from '../../lib/moderation.js';
import { bus } from '../../lib/bus.js';
import { MATCH_ID } from '../matches/runtime.js';

export const order = 30;

const bodySchema = z.object({ text: z.string().trim().min(1, 'message is empty').max(280, 'max 280 characters') });
const wire = (m) => ({ id: String(m._id), userId: String(m.userId), name: m.name, text: m.text, ts: new Date(m.createdAt).getTime() });

export async function register({ app, config, redis }) {
  // 5 messages per 10 seconds per fan, shared across instances when Redis is on.
  const limiter = createRateLimiter({ windowMs: config.chat.windowMs, max: config.chat.max, redis: redis?.pub });
  const router = Router();

  router.get('/:id/chat', asyncHandler(async (req, res) => {
    if (req.params.id !== MATCH_ID) throw new HttpError(404, 'match_not_found', 'Unknown match');
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const rows = await Chat.find({ matchId: MATCH_ID }).sort({ createdAt: -1 }).limit(limit).lean();
    res.json({ messages: rows.reverse().map(wire) });
  }));

  router.post('/:id/chat', authenticate, asyncHandler(async (req, res) => {
    if (req.params.id !== MATCH_ID) throw new HttpError(404, 'match_not_found', 'Unknown match');
    const { text } = parse(bodySchema, req.body);

    const rl = await limiter.hit(req.user.id);
    if (!rl.allowed) {
      res.set('Retry-After', String(Math.ceil(rl.retryAfterMs / 1000)));
      throw new HttpError(429, 'rate_limited', 'Slow down: 5 messages per 10 seconds', { retryAfterMs: rl.retryAfterMs });
    }

    const verdict = await moderate(text);
    if (!verdict.allowed) {
      throw new HttpError(422, 'message_blocked', `Message blocked: ${verdict.reason}`, { reason: verdict.reason });
    }

    const doc = await Chat.create({ matchId: MATCH_ID, userId: req.user.id, name: req.user.name, text });
    const message = wire(doc);
    bus.emit('broadcast', MATCH_ID, { type: 'chat', message });
    res.status(201).json({ message });
  }));

  app.use('/api/matches', router);
}

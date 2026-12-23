import { Router } from 'express';
import { z } from 'zod';
import { Prediction } from '../../models/Prediction.js';
import { asyncHandler, HttpError, parse } from '../../lib/http.js';
import { authenticate } from '../../middleware/auth.js';
import { bus } from '../../lib/bus.js';
import { BUCKETS, bucketForRuns, scorePrediction, rankRows } from '../../lib/scoring.js';
import { runtime, MATCH_ID } from '../matches/runtime.js';

export const order = 30;

const bodySchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(100),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

function assertMatch(id) {
  if (id !== MATCH_ID) throw new HttpError(404, 'match_not_found', `No match with id "${id}"`);
}

export async function getLeaderboard(matchId, limit = 50) {
  const rows = await Prediction.aggregate([
    { $match: { matchId, status: { $ne: 'void' } } },
    {
      $group: {
        _id: '$userId',
        points: { $sum: '$points' },
        predictions: { $sum: 1 },
        correct: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } },
        pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
      },
    },
    { $sort: { points: -1, correct: -1, _id: 1 } },
    { $limit: limit },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'u' } },
  ]);
  return rankRows(
    rows.map((r) => ({
      userId: String(r._id),
      name: r.u[0]?.name || 'Fan',
      points: r.points,
      predictions: r.predictions,
      correct: r.correct,
      pending: r.pending,
    })),
  );
}

export async function register({ app }) {
  const router = Router();

  // Place a prediction for an over that has not started yet.
  router.post('/:id/predictions', authenticate, asyncHandler(async (req, res) => {
    assertMatch(req.params.id);
    const { innings, over, bucket } = parse(bodySchema, req.body);
    await runtime.fresh();
    const open = runtime.openInfo();

    if (over > open.oversPerInnings) {
      throw new HttpError(400, 'invalid_over', `This match has ${open.oversPerInnings} overs per innings`);
    }
    const locked =
      innings < open.innings || (innings === open.innings && over <= open.maxOverStarted);
    if (locked) throw new HttpError(409, 'over_locked', 'That over has already started, predictions are closed');

    try {
      const p = await Prediction.create({
        matchId: MATCH_ID, round: open.round, innings, over, bucket, userId: req.user.id,
      });
      res.status(201).json({
        prediction: { id: String(p._id), innings, over, bucket, status: p.status, points: 0 },
      });
    } catch (e) {
      if (e.code === 11000) throw new HttpError(409, 'already_predicted', 'You already predicted this over');
      throw e;
    }
  }));

  router.get('/:id/predictions/mine', authenticate, asyncHandler(async (req, res) => {
    assertMatch(req.params.id);
    const list = await Prediction.find({ matchId: MATCH_ID, userId: req.user.id }).sort({ createdAt: -1 }).limit(30).lean();
    res.json({
      predictions: list.map((p) => ({
        innings: p.innings, over: p.over, bucket: p.bucket, status: p.status, points: p.points,
        actualRuns: p.actualRuns, actualBucket: p.actualBucket, round: p.round,
      })),
    });
  }));

  router.get('/:id/leaderboard', asyncHandler(async (req, res) => {
    assertMatch(req.params.id);
    res.json({ leaderboard: await getLeaderboard(MATCH_ID, 50), scoring: { exact: 10, adjacent: 3, buckets: BUCKETS } });
  }));

  app.use('/api/matches', router);

  // ---- scoring: runs when the simulator reports a finished over ----
  bus.on('over:complete', async (ev) => {
    try {
      const actualBucket = bucketForRuns(ev.runs);
      const pending = await Prediction.find({
        matchId: ev.matchId, round: ev.round, innings: ev.innings, over: ev.over, status: 'pending',
      }).lean();
      if (pending.length) {
        await Prediction.bulkWrite(
          pending.map((p) => ({
            updateOne: {
              filter: { _id: p._id, status: 'pending' },
              update: { $set: {
                status: 'scored', points: scorePrediction(p.bucket, actualBucket),
                actualRuns: ev.runs, actualBucket, scoredAt: new Date(),
              } },
            },
          })),
        );
      }
      bus.emit('broadcast', ev.matchId, { type: 'over_result', innings: ev.innings, over: ev.over, runs: ev.runs, bucket: actualBucket });
      bus.emit('broadcast', ev.matchId, { type: 'leaderboard', leaderboard: await getLeaderboard(ev.matchId, 20) });
    } catch (e) {
      console.error('[predictions] scoring failed:', e.message);
    }
  });

  // Overs that never get bowled (e.g. all out early) are voided, never scored.
  // Only overs AFTER the last bowled one are voided so this cannot race with scoring of the final over.
  bus.on('innings:end', (ev) => {
    const lastOver = ev.balls.length ? ev.balls[ev.balls.length - 1].over : 0;
    Prediction.updateMany(
      { matchId: ev.matchId, round: ev.round, innings: ev.innings, over: { $gt: lastOver }, status: 'pending' },
      { $set: { status: 'void' } },
    ).catch(() => {});
  });
  // Safety net: anything still pending from an older round (e.g. after an admin reset) is voided.
  bus.on('round:new', (ev) =>
    setTimeout(
      () =>
        Prediction.updateMany(
          { matchId: ev.matchId, round: { $lt: ev.round }, status: 'pending' },
          { $set: { status: 'void' } },
        ).catch(() => {}),
      5000,
    ).unref(),
  );
}

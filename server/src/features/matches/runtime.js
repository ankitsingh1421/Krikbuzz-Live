import { Ball } from '../../models/Ball.js';
import { MatchState } from '../../models/MatchState.js';
import { Counter, nextSeq } from '../../models/Counter.js';
import { computeScoreboard, runsInOver } from '../../lib/scoreboard.js';
import { generateDelivery } from '../../lib/engine.js';
import { inningsCtx, TEAMS, TITLE } from '../../lib/teams.js';
import { toWire } from '../../lib/wire.js';
import { bus } from '../../lib/bus.js';
import { config } from '../../config.js';

export const MATCH_ID = 'demo';

/**
 * The live engine for the demo match. One instance is the "leader" (it bowls the balls);
 * other instances only read state from MongoDB and fan out over WebSockets.
 */
class MatchRuntime {
  constructor() {
    this.state = null;
    this.balls = [];
    this.lastSeq = 0;
    this.leader = true;
    this.refreshedAt = 0;
    this.queue = Promise.resolve();
    this.rng = Math.random;
  }

  async init() {
    let doc = await MatchState.findById(MATCH_ID).lean();
    if (!doc) {
      doc = (await MatchState.create({ _id: MATCH_ID, oversPerInnings: config.simulator.oversPerInnings })).toObject();
    }
    this.state = doc;
    await this.reload();
  }

  async reload() {
    this.state = await MatchState.findById(MATCH_ID).lean();
    const { round, innings } = this.state;
    this.balls = await Ball.find({ matchId: MATCH_ID, round, innings }).sort({ seq: 1 }).lean();
    const c = await Counter.findById(MATCH_ID).lean();
    this.lastSeq = c?.seq || 0;
    this.refreshedAt = Date.now();
  }

  /** Followers re-read MongoDB (cheap, 300ms cache); the leader is always current in memory. */
  async fresh() {
    if (this.leader || Date.now() - this.refreshedAt < 300) return;
    await this.reload();
  }

  ctx() {
    const s = this.state;
    return inningsCtx({ round: s.round, innings: s.innings, oversPerInnings: s.oversPerInnings, target: s.target });
  }

  publicState() {
    const s = this.state;
    return {
      round: s.round, innings: s.innings, status: s.status, target: s.target,
      oversPerInnings: s.oversPerInnings, innings1: s.innings1, lastResult: s.lastResult,
    };
  }

  summary() {
    const sb = computeScoreboard(this.balls, this.ctx());
    const ctx = this.ctx();
    return {
      id: MATCH_ID, title: TITLE, status: this.state.status, round: this.state.round, innings: this.state.innings,
      battingTeam: ctx.battingTeam, score: { runs: sb.runs, wickets: sb.wickets, overs: sb.overs, runRate: sb.runRate },
      teams: TEAMS.map(({ name, short }) => ({ name, short })),
    };
  }

  snapshot() {
    const ctx = this.ctx();
    return {
      id: MATCH_ID,
      title: TITLE,
      teams: TEAMS.map(({ name, short }) => ({ name, short })),
      state: this.publicState(),
      ctx,
      scoreboard: computeScoreboard(this.balls, ctx),
      balls: this.balls.map(toWire),
      lastSeq: this.lastSeq,
    };
  }

  /** What the predictions feature needs to know to decide whether an over is still open. */
  openInfo() {
    const maxOverStarted = this.balls.reduce((m, b) => Math.max(m, b.over), 0);
    const s = this.state;
    return { round: s.round, innings: s.innings, maxOverStarted, oversPerInnings: s.oversPerInnings };
  }

  enqueue(fn) {
    const p = this.queue.then(fn);
    this.queue = p.catch(() => {});
    return p;
  }

  /** Bowl exactly one delivery (serialised: the timer and the admin endpoint cannot interleave). */
  step() {
    return this.enqueue(() => this._bowl());
  }

  async reset() {
    return this.enqueue(async () => {
      await this._newRound();
    });
  }

  async _bowl() {
    const s = this.state;
    const ctx = this.ctx();
    let sb = computeScoreboard(this.balls, ctx);
    if (sb.complete) {
      // Recovery path (e.g. crash between storing the last ball and rolling the innings over)
      await this._endInnings(sb);
      return this._bowl();
    }

    const d = generateDelivery(this.rng, { over: sb.over, oversPerInnings: s.oversPerInnings });
    const ballInOver = sb.ballInOver + (d.legal ? 1 : 0);
    const ball = {
      matchId: MATCH_ID, round: s.round, innings: s.innings, over: sb.over, ballInOver, legal: d.legal,
      batsman: sb.striker, nonStriker: sb.nonStriker, bowler: sb.bowler,
      runs: d.runs, extraType: d.extraType, extraRuns: d.extraRuns, total: d.runs + d.extraRuns,
      wicket: d.wicket, wicketType: d.wicketType,
      label: `${sb.over - 1}.${d.legal ? ballInOver : ballInOver + 1}`,
      createdAt: new Date(),
    };
    const after = computeScoreboard([...this.balls, ball], ctx);
    ball.score = { runs: after.runs, wickets: after.wickets, overs: after.overs, legalBalls: after.legalBalls, runRate: after.runRate };
    ball.seq = await nextSeq(MATCH_ID);

    const doc = (await Ball.create(ball)).toObject();
    this.balls.push(doc);
    this.lastSeq = doc.seq;
    bus.emit('ball', doc);

    const overDone = (doc.legal && after.legalBalls % 6 === 0) || after.complete;
    if (overDone) {
      bus.emit('over:complete', {
        matchId: MATCH_ID, round: s.round, innings: s.innings, over: doc.over, runs: runsInOver(this.balls, doc.over),
      });
    }
    if (after.complete) await this._endInnings(after);
    return doc;
  }

  async _save(patch) {
    Object.assign(this.state, patch);
    await MatchState.updateOne({ _id: MATCH_ID }, { $set: { ...patch, updatedAt: new Date() } });
  }

  async _endInnings(after) {
    const s = this.state;
    const ctx = this.ctx();
    bus.emit('innings:end', {
      matchId: MATCH_ID, round: s.round, innings: s.innings, scoreboard: after, balls: this.balls.slice(), ctx,
    });
    if (s.innings === 1) {
      await this._save({
        innings: 2,
        target: after.runs + 1,
        innings1: { team: ctx.battingTeam, runs: after.runs, wickets: after.wickets, overs: after.overs },
      });
      this.balls = [];
      bus.emit('broadcast', MATCH_ID, { type: 'state', event: 'innings_start', state: this.publicState() });
    } else {
      const text = resultText(ctx, s.target, after);
      const result = { round: s.round, text, innings1: s.innings1, innings2: { team: ctx.battingTeam, runs: after.runs, wickets: after.wickets, overs: after.overs } };
      bus.emit('match:end', { matchId: MATCH_ID, round: s.round, result });
      await this._save({ lastResult: result });
      await this._newRound();
    }
  }

  async _newRound() {
    const s = this.state;
    const round = s.round + 1;
    await this._save({ round, innings: 1, target: null, innings1: null, status: 'live' });
    this.balls = [];
    bus.emit('round:new', { matchId: MATCH_ID, round });
    bus.emit('broadcast', MATCH_ID, { type: 'state', event: 'new_round', state: this.publicState() });
    // keep storage bounded: only the last 4 rounds of deliveries are retained
    Ball.deleteMany({ matchId: MATCH_ID, round: { $lt: round - 4 } }).catch(() => {});
  }
}

export function resultText(ctx, target, after) {
  if (after.runs >= target) return `${ctx.battingTeam} won by ${10 - after.wickets} wickets`;
  if (after.runs === target - 1) return 'Match tied';
  return `${ctx.bowlingTeam} won by ${target - 1 - after.runs} runs`;
}

export const runtime = new MatchRuntime();

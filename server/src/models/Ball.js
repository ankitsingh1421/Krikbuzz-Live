import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    seq: { type: Number, required: true }, // strictly increasing per match, never reused
    round: { type: Number, required: true }, // demo match loops: round 1, 2, 3...
    innings: { type: Number, required: true },
    over: { type: Number, required: true }, // 1-based over number
    ballInOver: { type: Number, required: true }, // legal balls bowled in this over, including this one if legal
    legal: { type: Boolean, required: true },
    batsman: String,
    nonStriker: String,
    bowler: String,
    runs: { type: Number, default: 0 }, // runs off the bat
    extraType: { type: String, default: null }, // wide | noball | bye | legbye
    extraRuns: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    wicket: { type: Boolean, default: false },
    wicketType: { type: String, default: null },
    label: String, // e.g. "3.4"
    score: { type: Object }, // snapshot after this ball {runs,wickets,overs,legalBalls,runRate}
    commentary: { type: String, default: null },
    commentarySource: { type: String, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { minimize: false },
);
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, round: 1, innings: 1, seq: 1 });

export const Ball = mongoose.models.Ball || mongoose.model('Ball', ballSchema);

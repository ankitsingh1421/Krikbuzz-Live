import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    _id: String,
    round: { type: Number, default: 1 },
    innings: { type: Number, default: 1 },
    status: { type: String, default: 'live' },
    target: { type: Number, default: null },
    oversPerInnings: { type: Number, default: 5 },
    innings1: { type: Object, default: null },
    lastResult: { type: Object, default: null },
    updatedAt: { type: Date, default: Date.now },
  },
  { minimize: false },
);
export const MatchState = mongoose.models.MatchState || mongoose.model('MatchState', schema);

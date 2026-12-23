import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  matchId: { type: String, required: true },
  round: { type: Number, required: true },
  innings: { type: Number, required: true },
  over: { type: Number, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  bucket: { type: String, enum: ['0-5', '6-10', '11+'], required: true },
  status: { type: String, enum: ['pending', 'scored', 'void'], default: 'pending' },
  points: { type: Number, default: 0 },
  actualRuns: { type: Number, default: null },
  actualBucket: { type: String, default: null },
  createdAt: { type: Date, default: Date.now },
  scoredAt: { type: Date, default: null },
});
// One prediction per fan per over. Enforced by MongoDB, not just by application code.
schema.index({ matchId: 1, round: 1, innings: 1, over: 1, userId: 1 }, { unique: true });
schema.index({ matchId: 1, status: 1, userId: 1 });

export const Prediction = mongoose.models.Prediction || mongoose.model('Prediction', schema);

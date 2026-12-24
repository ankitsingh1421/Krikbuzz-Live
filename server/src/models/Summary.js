import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  matchId: String,
  round: Number,
  innings: Number,
  headline: String,
  highlights: [String],
  source: String, // 'llm' | 'rules'
  createdAt: { type: Date, default: Date.now },
});
schema.index({ matchId: 1, round: 1, innings: 1 }, { unique: true });
export const Summary = mongoose.models.Summary || mongoose.model('Summary', schema);

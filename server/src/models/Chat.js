import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  matchId: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: String,
  text: { type: String, required: true, maxlength: 280 },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 7 }, // keep a week
});
schema.index({ matchId: 1, createdAt: -1 });
export const Chat = mongoose.models.Chat || mongoose.model('Chat', schema);

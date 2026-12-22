import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });
export const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);

/** Atomic, gap-free-in-practice sequence generator (safe across instances). */
export async function nextSeq(matchId) {
  const doc = await Counter.findOneAndUpdate(
    { _id: matchId },
    { $inc: { seq: 1 } },
    { new: true, upsert: true },
  ).lean();
  return doc.seq;
}

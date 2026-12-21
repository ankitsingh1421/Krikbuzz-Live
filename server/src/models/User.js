import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 50 },
    passwordHash: { type: String, required: true },
    // Role is NEVER taken from a request body. It is set by the server only.
    role: { type: String, enum: ['fan', 'admin'], default: 'fan' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);

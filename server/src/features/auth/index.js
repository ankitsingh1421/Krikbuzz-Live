import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../../models/User.js';
import { config } from '../../config.js';
import { asyncHandler, HttpError, parse } from '../../lib/http.js';
import { authenticate, signToken } from '../../middleware/auth.js';

export const order = 5;

const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(120),
  password: z.string().min(6, 'password must be at least 6 characters').max(72),
  name: z.string().trim().min(1, 'name is required').max(50),
});
const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(72),
});

const publicUser = (u) => ({ id: String(u._id), email: u.email, name: u.name, role: u.role });
// Compare against a dummy hash when the user is unknown so timing does not reveal valid emails.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

// Small in-memory brute-force guard (per IP). Generous so load tests still work.
const attempts = new Map();
function guard(req, res, next) {
  const now = Date.now();
  const key = req.ip;
  const list = (attempts.get(key) || []).filter((t) => now - t < 60_000);
  list.push(now);
  attempts.set(key, list);
  if (list.length > 300) return next(new HttpError(429, 'too_many_requests', 'Too many auth attempts'));
  next();
}
setInterval(() => attempts.clear(), 10 * 60_000).unref();

export async function register({ app }) {
  const router = Router();

  router.post('/signup', guard, asyncHandler(async (req, res) => {
    const { email, password, name } = parse(signupSchema, req.body);
    if (await User.exists({ email })) throw new HttpError(409, 'email_taken', 'Email already registered');
    const passwordHash = await bcrypt.hash(password, 10);
    let user;
    try {
      user = await User.create({ email, name, passwordHash, role: 'fan' });
    } catch (e) {
      if (e.code === 11000) throw new HttpError(409, 'email_taken', 'Email already registered');
      throw e;
    }
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  }));

  router.post('/login', guard, asyncHandler(async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const user = await User.findOne({ email });
    const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, 'invalid_credentials', 'Wrong email or password');
    res.json({ token: signToken(user), user: publicUser(user) });
  }));

  router.get('/me', authenticate, asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id);
    if (!user) throw new HttpError(401, 'unauthorized', 'User no longer exists');
    res.json({ user: publicUser(user) });
  }));

  app.use('/api/auth', router);
  await seedAdmin();
}

async function seedAdmin() {
  const { adminEmail, adminPassword } = config;
  const passwordHash = await bcrypt.hash(adminPassword, 10);
  const existing = await User.findOne({ email: adminEmail });
  if (!existing) {
    await User.create({ email: adminEmail, name: 'Admin', passwordHash, role: 'admin' });
    console.log(`[auth] admin account created: ${adminEmail}`);
  } else if (existing.role !== 'admin' || !(await bcrypt.compare(adminPassword, existing.passwordHash))) {
    existing.role = 'admin';
    existing.passwordHash = passwordHash;
    await existing.save();
  }
}

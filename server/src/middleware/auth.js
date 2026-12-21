import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { HttpError } from '../lib/http.js';

export function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role, name: user.name }, config.jwtSecret, {
    expiresIn: config.jwtExpires,
  });
}

function readUser(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  try {
    const p = jwt.verify(token, config.jwtSecret);
    return { id: p.sub, role: p.role, name: p.name };
  } catch {
    return undefined; // token present but invalid
  }
}

export function authenticate(req, res, next) {
  const user = readUser(req);
  if (!user) return next(new HttpError(401, 'unauthorized', 'Missing or invalid bearer token'));
  req.user = user;
  next();
}

export function optionalAuth(req, res, next) {
  const user = readUser(req);
  if (user) req.user = user;
  next();
}

export const requireRole = (role) => (req, res, next) => {
  if (!req.user) return next(new HttpError(401, 'unauthorized', 'Login required'));
  if (req.user.role !== role) return next(new HttpError(403, 'forbidden', `${role} role required`));
  next();
};

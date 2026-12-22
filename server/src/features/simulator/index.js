import crypto from 'node:crypto';
import { config } from '../../config.js';
import { runtime } from '../matches/runtime.js';

export const order = 900; // start last, once every listener (hub, AI, predictions) is attached

const LOCK_KEY = 'kb:simulator:leader';
const LOCK_TTL_MS = 8000;

export async function register({ redis, instanceId }) {
  const { enabled, intervalMs } = config.simulator;
  if (!enabled) {
    runtime.leader = false;
    console.log('[simulator] disabled on this instance (follower)');
    return;
  }
  const me = `${instanceId}:${crypto.randomUUID().slice(0, 4)}`;

  // With Redis, exactly one simulator instance holds the lock; without it this instance is the leader.
  async function isLeader() {
    if (!redis) return true;
    try {
      const got = await redis.pub.set(LOCK_KEY, me, 'PX', LOCK_TTL_MS, 'NX');
      if (got === 'OK') return true;
      if ((await redis.pub.get(LOCK_KEY)) === me) {
        await redis.pub.pexpire(LOCK_KEY, LOCK_TTL_MS);
        return true;
      }
      return false;
    } catch {
      return runtime.leader; // Redis hiccup: keep the current role
    }
  }

  let next = Date.now() + intervalMs;
  const loop = async () => {
    try {
      const lead = await isLeader();
      if (lead && !runtime.leader) await runtime.reload(); // just took over: rebuild state from MongoDB
      runtime.leader = lead;
      if (lead) await runtime.step();
    } catch (e) {
      console.error('[simulator] tick failed:', e.message);
    }
    next += intervalMs;
    setTimeout(loop, Math.max(0, next - Date.now())).unref?.();
  };
  runtime.leader = !redis; // until the first lock attempt resolves
  setTimeout(loop, 500);
  console.log(`[simulator] demo match live, one ball every ${intervalMs}ms`);
}

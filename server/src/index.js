import http from 'node:http';
import crypto from 'node:crypto';
import { config } from './config.js';
import { createApp } from './app.js';
import { connectDb, disconnectDb } from './db.js';
import { loadFeatures } from './features/index.js';
import { notFound, errorHandler } from './lib/http.js';
import { createRedis } from './lib/redis.js';

const app = createApp();
const server = http.createServer(app);
const instanceId = crypto.randomUUID().slice(0, 8);

await connectDb();
const redis = createRedis(config.redisUrl);
const ctx = { app, server, config, redis, instanceId };
await loadFeatures(ctx);

app.use(notFound);
app.use(errorHandler);

server.listen(config.port, () => {
  console.log(`[server] ${instanceId} listening on :${config.port} (${config.env})${redis ? ' with redis' : ''}`);
});

async function shutdown(signal) {
  console.log(`[server] ${signal}, shutting down`);
  server.close();
  try { redis?.pub.disconnect(); redis?.sub.disconnect(); } catch { /* ignore */ }
  await disconnectDb();
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

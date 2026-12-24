import 'dotenv/config';

const int = (v, d) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : d);
const env = process.env;

export const config = {
  env: env.NODE_ENV || 'development',
  port: int(env.PORT, 4000),
  mongoUri: env.MONGODB_URI || 'mongodb://127.0.0.1:27017/krikbuzz',
  jwtSecret: env.JWT_SECRET || 'dev-secret-change-me',
  jwtExpires: '7d',
  corsOrigins: (env.CORS_ORIGINS || '*').split(',').map((s) => s.trim()).filter(Boolean),
  redisUrl: env.REDIS_URL || '',
  adminEmail: (env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase(),
  adminPassword: env.ADMIN_PASSWORD || 'ChangeMeAdmin123',
  maxWsConnections: int(env.MAX_WS_CONNECTIONS, 20000),
  simulator: {
    enabled: env.SIMULATOR_ENABLED !== 'false',
    intervalMs: int(env.BALL_INTERVAL_MS, 2500),
    oversPerInnings: int(env.OVERS_PER_INNINGS, 5),
  },
  chat: { windowMs: 10_000, max: 5 },
  llm: {
    provider: (env.LLM_PROVIDER || '').toLowerCase(),
    geminiKey: env.GEMINI_API_KEY || '',
    geminiModel: env.GEMINI_MODEL || 'gemini-2.0-flash',
    groqKey: env.GROQ_API_KEY || '',
    groqModel: env.GROQ_MODEL || 'llama-3.1-8b-instant',
    openrouterKey: env.OPENROUTER_API_KEY || '',
    openrouterModel: env.OPENROUTER_MODEL || 'meta-llama/llama-3.1-8b-instruct:free',
    timeoutMs: int(env.LLM_TIMEOUT_MS, 4000),
    rpm: int(env.LLM_RPM, 10), // requests per minute we allow ourselves (set to your provider's free-tier limit minus a margin)
    commentaryMode: env.COMMENTARY_MODE || 'llm',
  },
};

if (config.env === 'production' && config.jwtSecret === 'dev-secret-change-me') {
  throw new Error('JWT_SECRET must be set in production');
}

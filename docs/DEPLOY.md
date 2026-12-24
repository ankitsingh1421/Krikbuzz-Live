# Deploy (free tiers)

Order: **MongoDB Atlas → API (Render) → client (Vercel) → verify**. Redis is optional.

## 1. MongoDB Atlas
1. Create a free M0 cluster, a database user, and allow network access `0.0.0.0/0`.
2. Copy the connection string, e.g. `mongodb+srv://USER:PASS@cluster.mongodb.net/krikbuzz`.

## 2. API on Render
1. Push the repo to GitHub. Render → New → Blueprint (uses `render.yaml`) or New Web Service with root dir `server`, build `npm ci`, start `npm start`, health check `/api/health`.
2. Environment variables: `MONGODB_URI`, `JWT_SECRET` (long random), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CORS_ORIGINS` (your Vercel URL, set after step 3), `GEMINI_API_KEY` or `GROQ_API_KEY` (optional).
3. Important: Render's free plan sleeps, which stops the demo match and WebSockets. Use a paid instance for the evaluation, or ping `/api/health` every 5 minutes (UptimeRobot) and accept cold starts. Railway or Fly.io also work (WebSockets supported).
4. Note the URL, e.g. `https://krikbuzz-api.onrender.com`.

## 3. Client on Vercel
1. New Project → import the repo, **Root Directory = `client`**, framework Vite.
2. Env var: `VITE_API_URL=https://krikbuzz-api.onrender.com` (no trailing slash). Deploy.
3. Go back to Render and set `CORS_ORIGINS` to the Vercel URL.

## 4. Optional: scale to 2 instances (G1)
Create a free Upstash Redis, set `REDIS_URL` on every API instance, then run 2 instances. A Redis lock elects one simulator; balls reach fans on both instances via pub/sub. Locally: `docker compose up --build`.

## 5. Verify
```bash
curl https://YOUR-API/api/health
cd server && BASE_URL=https://YOUR-API ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run test:contract
```
Open the Vercel URL, sign up, predict an over, chat, ask "Who is the top scorer?". Install the PWA from the browser menu.

## AI keys
Gemini: https://aistudio.google.com/apikey. Groq: https://console.groq.com. Check the current model names and set `GEMINI_MODEL` / `GROQ_MODEL` if the defaults are retired.

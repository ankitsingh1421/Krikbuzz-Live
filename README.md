# Krikbuzz Live

A real-time cricket match centre: live scoreboard, ball-by-ball feed with AI commentary, over predictions with a leaderboard, fan chat with AI moderation, and "Ask the match", an assistant that answers only from stored data.

**Stack:** React (Vite) · Node + Express · MongoDB · native WebSockets (`ws`) · optional Redis pub/sub · Gemini / Groq / OpenRouter for AI.

```
 React client ──REST──▶ Express API ──▶ MongoDB (users, balls, predictions, chat, summaries)
      │                    │  ▲
      └────WebSocket───▶ WS hub ◀── event bus ◀── Match runtime (ball simulator, leader only)
                           ▲  Redis pub/sub (optional): fans balls out across API instances
                           └─ AI: commentary per ball, moderation, Ask the match, innings summary
```

## Run locally
```bash
# 1. MongoDB: local install, or a free Atlas URI
cd server && cp .env.example .env      # set MONGODB_URI, JWT_SECRET, ADMIN_PASSWORD
npm install && npm run dev             # API + simulator on :4000
# 2. client
cd ../client && npm install && npm run dev   # http://localhost:5173
```
Add `GEMINI_API_KEY` or `GROQ_API_KEY` to `server/.env` to switch on LLM commentary, moderation and Q&A. Without a key everything still works through rule-based fallbacks.

Two instances + Redis + nginx: `docker compose up --build`, then use `http://localhost:8080`.

## Tests
```bash
cd server
npm test                                    # unit tests (scoreboard, scoring, replay, rate limit, moderation, AI guards)
BASE_URL=http://localhost:4000 npm run test:contract   # contract tests against a running server (also works on your live URL)
```

## Contract
| Endpoint | Notes |
|---|---|
| `GET /api/health` | `{status:"ok"}` |
| `POST /api/auth/signup`, `/login` | `{token,user}`, Bearer auth, role comes from the server only |
| `GET /api/matches` | array of matches (`demo`) |
| `GET /api/matches/:id` | snapshot: state, lineup context, scoreboard, current-innings balls, `lastSeq` |
| `GET /api/matches/:id/balls?since=<seq>` | `{balls:[...]}` every ball after `seq`, ascending |
| `WS /ws?matchId=demo&since=<seq>` | `{type:"ball", seq, ...}`; replays the gap first |
| `POST /api/matches/:id/predictions` | `{innings,over,bucket}` 201, 400 invalid, 409 locked or duplicate |
| `GET /api/matches/:id/leaderboard` | live ranking |
| `POST /api/matches/:id/chat` | 201, 422 blocked by moderation, 429 rate limited (5 per 10s) |
| `POST /api/matches/:id/ask` | `{answer, grounded, source}` |
| `POST /api/matches/:id/simulate` | admin only (`{balls:n}` or `{action:"reset"}`) |
Extras: `GET /api/matches/:id/summaries`, `GET /api/matches/:id/predictions/mine`, `GET /api/stats`.

More: [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md) (viva answers), [docs/DEPLOY.md](docs/DEPLOY.md), [docs/COMMIT_PLAN.md](docs/COMMIT_PLAN.md).

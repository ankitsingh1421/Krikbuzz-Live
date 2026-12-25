# Krikbuzz Live
 
A real-time cricket match centre for fans on their phones: live scoreboard, ball-by-ball feed with AI commentary, over predictions with a leaderboard, fan chat with AI moderation, and "Ask the match", an assistant that answers only from stored data.
 
- **Live app:** [krikbuzz-live-ivory-eight.vercel.app](https://krikbuzz-live-ivory-eight.vercel.app/) · **API:** [https://krikbuzz-live-l-fobw.fly.dev](https://krikbuzz-live-l-fobw.fly.dev/api/health)
- **Stack:** React (Vite) · Node.js + Express · MongoDB · native WebSockets (`ws`) · optional Redis pub/sub · Gemini / Groq / OpenRouter
- Architecture, data model and trade-offs: see [ARCHITECTURE.md](ARCHITECTURE.md)
 
## 1. Setup
 
Prerequisites: Node 20+, a MongoDB URI (local or free Atlas M0). Redis is optional.
 
```bash
git clone https://github.com/ankitsingh1421/Krikbuzz-Live && cd krikbuzz-live
 
# API + demo-match simulator
cd server
cp .env.example .env        # fill in MONGODB_URI, JWT_SECRET, ADMIN_PASSWORD (AI keys optional)
npm install
npm run dev                 # http://localhost:4000
 
# Web client (new terminal)
cd client
cp .env.example .env        # leave VITE_API_URL empty in dev (Vite proxies /api and /ws)
npm install
npm run dev                 # http://localhost:5173
```
 
Two API instances + Redis + nginx: `docker compose up --build`, then use `http://localhost:8080`.
Deployment: [docs/DEPLOY.md](docs/DEPLOY.md).
 
### Environment variables (`server/.env.example`, `client/.env.example`)
| Variable | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes in production | signs auth tokens (the server refuses to start in production with the default) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | yes | admin account, created or reset on every boot |
| `CORS_ORIGINS` | production | allowed web origin(s), comma separated |
| `BALL_INTERVAL_MS` / `OVERS_PER_INNINGS` | no | simulator speed (default 2500 ms) and innings length (default 5) |
| `SIMULATOR_ENABLED` | no | set `false` on a follower instance |
| `REDIS_URL` | no | turns on multi-instance fan-out, simulator leader lock, shared rate limits |
| `GEMINI_API_KEY` / `GROQ_API_KEY` / `OPENROUTER_API_KEY` | no | turns on LLM commentary, moderation, Q&A and summaries; without a key rule-based fallbacks are used |
| `VITE_API_URL` (client) | production | API origin, no trailing slash |
 
## 2. Test logins
 
| Role | Email | Password |
|---|---|---|
| admin | `admin@krikbuzz.live` | `ChangeMeAdmin123` (defaults, whatever you set in `ADMIN_EMAIL` / `ADMIN_PASSWORD`) |
| fan | create one via the app or curl | any password of 6+ characters |
 
```bash
curl -X POST $API/api/auth/signup -H 'Content-Type: application/json' \
  -d '{"email":"fan1@test.dev","password":"secret123","name":"Fan One"}'
# admin: bowl 3 extra balls immediately
TOKEN=$(curl -s -X POST $API/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@krikbuzz.live","password":"ChangeMeAdmin123"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -X POST $API/api/matches/demo/simulate -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"balls":3}'
```
Roles are never accepted from a request body, so a signup that sends `"role":"admin"` still creates a fan.
 
## 3. Tests
```bash
cd server
npm test                                                  # 29 unit tests
BASE_URL=http://localhost:4000 npm run test:contract      # contract tests against a running server or your live URL
```
Unit tests cover: scoreboard (200 simulated innings), prediction scoring and ranking, reconnect replay ordering, rate limiter, moderation, AI number guards, validation.
Contract tests cover: health, auth, matches and balls, WebSocket cadence, reconnect replay, 50 concurrent clients, predictions, chat (422 and 429), ask, admin-only simulate.
 
## 4. Required endpoints (names exactly as specified)
| Method and path | Result |
|---|---|
| `GET /api/health` | `{ "status": "ok" }` |
| `POST /api/auth/signup`, `POST /api/auth/login` | `{ token, user }`, Bearer auth |
| `GET /api/matches` | list of matches (id `demo`) |
| `GET /api/matches/:id/balls?since=<seq>` | `{ balls: [...] }` every ball after `seq`, ascending |
| `WS /ws?matchId=<id>&since=<seq>` | JSON messages with `"type":"ball"` and an increasing integer `"seq"` |
| `POST /api/matches/:id/predictions` | body `{innings, over, bucket}`, bucket is `0-5`, `6-10` or `11+` |
| `GET /api/matches/:id/leaderboard` | ranked fans |
| `POST /api/matches/:id/chat` | `{text}`: 201, 422 blocked, 429 rate limited |
| `POST /api/matches/:id/ask` | `{ answer: "..." }` (plus `grounded`, `source`) |
| `POST /api/matches/:id/simulate` | admin only |
 
Extras (additive): `GET /api/matches/:id`, `GET /api/matches/:id/chat`, `GET /api/matches/:id/summaries`, `GET /api/matches/:id/predictions/mine`, `GET /api/auth/me`, `GET /api/stats`.
 
## 5. Feature status
Update the last column after you run the contract tests on your live link.
 
| ID | Requirement | Status | Where | Verified |
|---|---|---|---|---|
| M1 | Auth and roles (fan, admin) enforced on the server | Done | `features/auth`, `middleware/auth.js` | unit + contract |
| M2 | Sequenced balls, correct scoreboard (legal-ball overs, run rate) | Done | `lib/scoreboard.js`, `models/Counter.js` | unit (200 innings) |
| M3 | WebSocket fan-out, reconnect replay in order | Done | `features/realtime`, `lib/fanConn.js` | unit + contract |
| M4 | Predictions: lock, one per over, 10/3 scoring, live leaderboard | Done | `features/predictions`, `lib/scoring.js` | unit + contract |
| M5 | Chat: realtime, 5 per 10 s limit, AI moderation (422) | Done | `features/chat`, `lib/moderation.js`, `lib/rateLimiter.js` | unit + contract |
| M6a | Non-blocking per-ball AI commentary, grounded in ball data | Done | `features/ai/commentary.js`, `lib/commentary.js` | unit |
| M6b | "Ask the match": grounded answers, refusals | Done | `lib/ask.js`, `features/ai` | unit + contract |
| M7 | Responsive UI, loading, empty and error states, a11y basics | Done | `client/src` | manual |
| G1 | Two instances via Redis pub/sub | Done | `features/realtime`, `features/simulator`, `docker-compose.yml` | manual (docker compose) |
| G2 | AI innings summary, 3 highlights | Done | `lib/summary.js`, `features/ai/index.js` | unit-level guards |
| Bonus | PWA with offline scorecard | Done | `client/public/sw.js`, `useMatch.js` cache | manual |
| Bonus | Voice "Ask the match" | Done | `client/src/components/Ask.jsx` | manual (Chrome) |
| Bonus | Wicket notifications | Partial | local notifications while the app is open; closed-app web push is not implemented | manual |
 
### Known limitations
- Moderation fails open if the LLM is down (rules still run).
- `simulate` must hit the simulator instance when running 2 instances (a follower returns 409).
- The in-memory auth throttle is per instance; chat, ask limits use Redis when present.
- Per-ball LLM commentary can exceed free-tier quotas; the template fallback keeps every ball covered.
 
## 6. AI usage log
 
### A. AI inside the product
| Feature | Provider / fallback | Input to the model | Guardrail |
|---|---|---|---|
| Ball commentary | Gemini / Groq / OpenRouter, else templates | one ball's JSON only | one line, every digit must exist in the ball data, else template |
| Chat moderation | rules first, then LLM ALLOW/BLOCK | the message as quoted, untrusted text | fails open; rules always run |
| Ask the match | deterministic rules first, LLM only for unmatched | JSON facts computed from stored balls + the question | `CANNOT_ANSWER`, number check against facts, out-of-scope refusal |
| Innings summary | rule-built highlights, LLM may reword | facts + draft highlights | must return 3 strings; numbers checked |
Prompts live in `server/src/lib/commentary.js`, `moderation.js`, `ask.js`, `summary.js`. The provider client and circuit breaker are in `lib/llm.js`.
 
 ### B. AI used to build this project
I used Claude (Anthropic) as a pair-programming assistant. Claude wrote the first drafts of most of the code; I set the scope and architecture requirements, ran every part, tested it, reviewed it and decided what to change.

| Stage | What Claude did | What I did |
|---|---|---|
| Phase | My Contribution | AI Assistance & Validation |
| Planning | Analysed the problem statement, finalised the tech stack (React, Express, MongoDB, WebSocket, Redis), identified core features, and planned the module structure and 5-day development timeline. | Used Claude AI to review the architecture, suggest improvements, and prioritise evaluation requirements. |
| Day 1–2: Auth, Ball Model, Scoreboard & Simulator | Implemented the authentication flow, role-based access control, ball model, scoreboard logic, and match simulation. Wrote and executed unit tests and verified the ball sequence and scoring calculations. | Used AI for initial code suggestions, test-case generation, and debugging edge cases. Manually reviewed and modified the generated code. |
| Day 3: Realtime, Replay & Predictions | Built and integrated the WebSocket connection flow, fan connection handling, replay functionality, and prediction logic. Tested reconnection scenarios by switching Wi-Fi off/on and verified locked-over behaviour. | Used AI to assist with WebSocket architecture, reconnect handling, and prediction-scoring improvements. |
| Day 4: Chat & AI Features | Integrated the chat system, moderation rules, AI commentary, Ask the Match, and match summaries. Configured my AI API key and tested error handling, including 429 and 422 responses, refusal cases, and fallback behaviour. | Used AI to generate initial integration snippets, improve prompts, and troubleshoot API errors. Handled the integration, configuration, and manual testing myself. |
| Day 5: Client, Documentation & Deployment | Developed the React frontend, refined the UI/UX based on my own feedback, added the admin tab, prepared documentation, and deployed the application on Render and Vercel. Tested the application on mobile and executed contract tests against the live deployment. | Used Claude AI for initial frontend scaffolding, design suggestions, documentation assistance, and deployment troubleshooting. Applied the Emil Kowalski design-engineering skill to improve the visual design. |

I can explain each module, and [ARCHITECTURE.md](ARCHITECTURE.md) records the reasoning behind each design choice.
I understand and can explain every module; see [ARCHITECTURE.md](ARCHITECTURE.md) for the reasoning behind each choice.
 

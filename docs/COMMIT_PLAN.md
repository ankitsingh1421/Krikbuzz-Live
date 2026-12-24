# 5-day commit plan (3 phases)

Every day's files boot on their own: the server auto-loads whatever `server/src/features/*` folders exist, so each commit runs.
Make 2 to 4 commits per day with the messages below. Backdating is not needed; just commit one day at a time.

First time: `git init && git branch -M main && git remote add origin <your-repo-url>`

## Phase 1: Foundation
### Day 1: scaffold, auth, roles
```bash
git add .gitignore server/package.json server/package-lock.json server/.env.example server/src/config.js server/src/app.js server/src/db.js server/src/index.js server/src/features/index.js server/src/lib/bus.js server/src/lib/http.js server/src/lib/redis.js
git commit -m "chore(server): express skeleton, config, health endpoint, feature loader"
git add server/src/models/User.js server/src/middleware server/src/features/auth
git commit -m "feat(auth): signup/login with bcrypt + JWT, fan/admin roles enforced on server, admin seeding"
git add server/tests/unit/http.test.js README.md
git commit -m "test(server): validation tests; docs: readme"
git push -u origin main
```
### Day 2: live feed and data model
```bash
git add server/src/models/Ball.js server/src/models/Counter.js server/src/models/MatchState.js server/src/lib/teams.js server/src/lib/scoreboard.js
git commit -m " sequenced ball model, atomic seq counter, scoreboard (legal-ball overs, run rate, strike rotation)"
git add server/src/lib/engine.js server/src/lib/wire.js server/src/features/matches server/src/features/simulator
git commit -m " looping demo match, GET matches/balls?since, admin-only simulate"
git add server/tests/unit/scoreboard.test.js
git commit -m " scoreboard invariants over 200 simulated innings"
git push
```
## Phase 2: Realtime and engagement
### Day 3: WebSocket hub, replay, predictions
```bash
git add server/src/lib/fanConn.js server/src/features/realtime server/tests/unit/fanConn.test.js
git commit -m " WebSocket hub, ordered replay on reconnect, Redis pub/sub fan-out, leader-elected simulator"
git add server/src/models/Prediction.js server/src/lib/scoring.js server/src/features/predictions server/tests/unit/scoring.test.js
git commit -m "per-over buckets, lock on over start, unique index, scoring 10/3, live leaderboard"
git push
```
### Day 4: chat and AI
```bash
git add server/src/models/Chat.js server/src/lib/rateLimiter.js server/src/lib/moderation.js server/src/features/chat server/tests/unit/rateLimiter.test.js server/tests/unit/moderation.test.js
git commit -m " realtime chat, 5/10s sliding-window limit, rule + LLM moderation (422)"
git add server/src/lib/llm.js server/src/lib/commentary.js server/src/features/ai/commentary.js server/tests/unit/commentary.test.js
git commit -m " non-blocking per-ball commentary with number guard and template fallback"
git add server/src/lib/facts.js server/src/lib/ask.js server/src/lib/summary.js server/src/models/Summary.js server/src/features/ai/index.js server/tests/unit/ask.test.js
git commit -m " grounded Ask the match with refusals, innings summary with 3 highlights"
git push
```
## Phase 3: Experience and shipping
### Day 5: client, PWA, tests, deploy
```bash
git add server/scripts client/package.json client/package-lock.json client/vite.config.js client/index.html client/.env.example client/vercel.json client/src/lib client/src/main.jsx client/src/App.jsx client/src/styles.css client/src/components/Account.jsx client/src/components/Scoreboard.jsx client/src/components/Feed.jsx client/src/components/Segmented.jsx client/src/components/Tabs.jsx server/tests/unit/shared.test.js
git commit -m "feat(client): mobile-first live scoreboard and ball feed with replay-on-reconnect"
git add client/src/components/Predict.jsx client/src/components/Chat.jsx client/src/components/Ask.jsx
git commit -m "feat(client): predictions, leaderboard, fan chat, Ask the match with voice"
git add client/public
git commit -m "feat(pwa): installable app, offline scorecard, wicket notifications"
git add server/tests/contract server/Dockerfile server/.dockerignore docker-compose.yml nginx.conf render.yaml .github docs
git commit -m "chore: contract tests, docker compose (2 instances + redis), CI, deploy docs"
git push
```
Tip: run `git status` after Day 5; anything left over goes in a final "chore: polish" commit.

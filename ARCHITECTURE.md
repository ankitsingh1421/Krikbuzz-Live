# Architecture
 
## 1. System diagram
```mermaid
flowchart LR
  subgraph Client["React client (PWA)"]
    UI[Scoreboard / Feed / Predict / Chat / Ask]
    Hook["useMatch: REST snapshot + WS with since=lastSeq"]
  end
  subgraph API["Express API (1..N instances)"]
    REST[REST routes + auth + validation]
    HUB["WebSocket hub (rooms, FanConn per fan)"]
    BUS((Event bus))
    RT["Match runtime + simulator (leader only)"]
    AI["AI: commentary, moderation, ask, summary"]
    PRED[Predictions scoring]
  end
  DB[(MongoDB)]
  R[(Redis: pub/sub, leader lock, rate limits)]
  LLM[[Gemini / Groq / OpenRouter]]
 
  UI --> REST
  Hook <-->|ws /ws?matchId&since| HUB
  RT -->|ball, over:complete, innings:end| BUS
  BUS --> HUB
  BUS --> PRED
  BUS --> AI
  RT --> DB
  REST --> DB
  PRED --> DB
  AI --> DB
  AI --> LLM
  HUB <--> R
  RT -. leader lock .- R
```
 
## 2. Life of one ball
1. The simulator (leader instance) asks the engine for a delivery, derives striker/bowler from the innings so far, computes the post-ball score, takes the next `seq` from an atomic Mongo counter and **inserts the ball**.
2. It emits `ball` on the in-process event bus. The hub serialises the message once and fans it out (through Redis pub/sub if configured) to every connected fan of that match.
3. If the over just finished, `over:complete` fires: predictions are scored (10 / 3 / 0) and a `leaderboard` message is broadcast. If the innings finished, `innings:end` triggers the summary and the next innings or round begins.
4. Separately, the commentary worker generates one line (LLM with number guard, else template), stores it on the ball and broadcasts `commentary`. The ball was already delivered, so AI latency never blocks the feed.
 
## 3. Reconnect (M3)
```mermaid
sequenceDiagram
  participant C as Client (lastSeq=41)
  participant H as Hub / FanConn
  participant D as MongoDB
  C->>H: connect /ws?matchId=demo&since=41
  H->>D: balls with seq > 41, ascending, in batches
  H-->>C: ball 42, 43, 44 (replay)
  Note over H: live balls that arrive meanwhile wait behind the replay on one promise chain
  H-->>C: ball 45 (live)
  Note over H: seq <= lastSeq is dropped, a gap is back-filled from MongoDB
```
 
## 4. Data model (MongoDB)
| Collection | Key fields | Indexes and rules |
|---|---|---|
| `users` | email, name, passwordHash (bcrypt), role `fan`/`admin` | unique email; role set only by the server |
| `balls` | matchId, **seq**, round, innings, over, ballInOver, legal, batsman, nonStriker, bowler, runs, extraType, extraRuns, total, wicket, wicketType, label, score snapshot, commentary, commentarySource, createdAt | unique `(matchId, seq)`; `(matchId, round, innings, seq)` |
| `counters` | `_id` = matchId, seq | atomic `$inc` gives the sequence number |
| `matchstates` | round, innings, status, target, oversPerInnings, innings1, lastResult | one document per match; rebuilds the runtime after restarts |
| `predictions` | matchId, round, innings, over, userId, bucket, status `pending/scored/void`, points, actualRuns | **unique `(matchId, round, innings, over, userId)`** = one prediction per fan per over |
| `chats` | matchId, userId, name, text, createdAt | TTL 7 days |
| `summaries` | matchId, round, innings, headline, highlights[3], source | unique `(matchId, round, innings)` |
 
Scoreboard rules: overs count **legal balls only** (wides and no-balls add runs but no ball); run rate = runs x 6 / legal balls; odd runs or byes rotate the strike; strike also changes at the end of an over; a wicket brings in the next batter. The same pure `scoreboard.js` runs on server and client, so replayed balls always give the same card.
 
## 5. Module map
`server/src/features/*` are plugins auto-loaded in `order`: auth, matches (REST + runtime), realtime, predictions, chat, ai, simulator (last). They communicate through the event bus, not by importing each other (except the shared `matches/runtime.js`).
`server/src/lib/*` holds the pure, unit-tested logic: scoreboard, engine, scoring, fanConn, rateLimiter, moderation, commentary, ask, summary, facts.
 
## 6. Trade-offs
| Decision | Why | Cost / what I'd do next |
|---|---|---|
| Native `ws` instead of Socket.IO | smaller, faster, full control over replay ordering | I wrote reconnect and heartbeats myself; the client has its own backoff |
| `seq` from a Mongo counter | simple, atomic, survives restarts and multiple instances | one hot document; at huge write rates I would shard or batch per match |
| Replay from MongoDB | correct and stateless | reconnect storms hit the DB; fix with an in-memory ring buffer of recent balls per instance |
| Event bus + feature folders | each day's work boots alone, loose coupling | in-process only; cross-instance events go through Redis |
| Simulator leader via Redis lock | exactly one source of balls with 2+ instances | a short gap during failover; follower rebuilds state from MongoDB |
| Scoreboard computed from balls (not stored) | single source of truth, "correct to the ball" | O(n) per ball, tiny for an innings |
| AI never on the critical path | feed stays under 1 s even if the LLM is slow | a ball briefly shows no commentary |
| Rules first, LLM second (ask, moderation) | exact numbers, no hallucinated stats, free and fast | the rule set must be extended for new question types |
| Moderation fails open | the LLM being down must not stop the chat | rules still catch the obvious abuse |
| Predictions locked by in-memory runtime state | no extra DB read per request | followers refresh state (300 ms cache) before checking the lock |
| JWT with role claim | stateless, cheap | a demoted admin keeps the role until the token expires (7 days) |
 
## 7. What breaks first at 100,000 fans
1. One Node process per socket count and per-socket `send` cost: add API instances, Redis fans out.
2. Reconnect stampede hitting MongoDB: ring buffer plus jittered backoff (jitter is built).
3. Chat amplification to every socket: slow mode, sampling, room sharding.
4. LLM quota for commentary: template fallback and a circuit breaker are built; a paid tier or batching comes next.
 
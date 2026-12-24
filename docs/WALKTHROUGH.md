# Walkthrough answers

## How does a reconnecting fan get missed balls?
Every ball has a per-match `seq` from an atomic MongoDB counter. The client remembers the last `seq` it applied and reconnects to `/ws?matchId=demo&since=<seq>`. The server's `FanConn` (`server/src/lib/fanConn.js`) puts everything on one promise chain per connection: first it replays stored balls with `seq > since` in batches, in order; live balls that arrive meanwhile queue behind the replay; duplicates (`seq <= lastSeq`) are dropped; and if a live ball skips ahead (lost pub/sub message) the gap is back-filled from MongoDB before it is sent. The client also dedupes by `seq`. Covered by `tests/unit/fanConn.test.js`.

## How do you stop the AI inventing stats?
1. Commentary is generated from one ball's own JSON, and any digit in the output must already appear in that JSON; otherwise a template line is used (`lib/commentary.js`).
2. "Ask the match" answers first with deterministic rules over facts computed from stored balls (exact numbers). Only unmatched questions reach the LLM, which sees the same facts, must say `CANNOT_ANSWER` when unsure, and whose answer is discarded if it contains any number not present in the facts (`lib/ask.js`).
3. Predictions, history, weather and other out-of-scope questions are refused.
4. The LLM never blocks the feed: balls broadcast first, commentary follows as a separate message; a circuit breaker and queue cap fall back to templates.
5. Summaries use rule-built highlights; the LLM can only reword them and is number-checked.

## What breaks first at 100,000 fans?
1. **A single Node process**: ~100k sockets means memory per connection and CPU for one `send` per socket per ball. Fix: many stateless API instances behind a load balancer; Redis pub/sub (already built) fans each ball to all of them. The ball is serialised once per instance.
2. **Reconnect stampede**: a network blip makes everyone reconnect and replay from MongoDB at once. Fix: client jitter (built), a per-instance in-memory ring buffer of the last few hundred balls so replays skip MongoDB, and connection-rate limits.
3. **Chat amplification**: every message goes to 100k sockets. Fix: slow mode, sampling and sharding chat rooms.
4. **Payload size**: balls carry a score snapshot; clients compute the full scorecard locally, so payloads stay small.
5. **LLM quotas**: per-ball commentary is rate-limited by providers. Fix: shared commentary generated once (already the case), template fallback (built), a paid tier.
MongoDB is not on the hot path for live fan-out: balls are published from memory after the insert.

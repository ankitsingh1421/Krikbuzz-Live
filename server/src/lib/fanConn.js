/**
 * One connected fan. Guarantees that balls are delivered in strict seq order with no gaps:
 *   1. on connect with ?since=N the missed balls (seq > N) are replayed from storage first,
 *   2. live balls that arrive while replaying are queued behind the replay,
 *   3. if a live ball ever skips ahead (e.g. a lost pub/sub message) the gap is back-filled from storage.
 */
export class FanConn {
  /**
   * @param {object} o
   * @param {(raw:string)=>void} o.send         write a raw JSON string to the socket
   * @param {(afterSeq:number, limit:number)=>Promise<object[]>} o.fetchSince  stored balls with seq > afterSeq, ascending (wire shape)
   * @param {()=>Promise<number>} o.latestSeq   newest stored seq (used when the client sends no `since`)
   * @param {number|null} o.since               client's last seen seq, or null for "start from now"
   */
  constructor({ send, fetchSince, latestSeq, since, batch = 500 }) {
    this.send = send;
    this.fetchSince = fetchSince;
    this.latestSeq = latestSeq;
    this.lastSeq = since;
    this.batch = batch;
    this.chain = Promise.resolve();
    this.closed = false;
  }

  start() {
    this.chain = this.chain
      .then(async () => {
        if (this.lastSeq === null) this.lastSeq = await this.latestSeq();
        else await this.catchUp(Infinity);
      })
      .catch((e) => console.error('[fan] replay failed:', e.message));
  }

  async catchUp(upTo) {
    for (;;) {
      if (this.closed) return;
      const balls = await this.fetchSince(this.lastSeq, this.batch);
      for (const b of balls) {
        if (b.seq > upTo) return;
        this.send(JSON.stringify({ type: 'ball', ...b }));
        this.lastSeq = b.seq;
      }
      if (balls.length < this.batch || this.lastSeq >= upTo) return;
    }
  }

  deliverBall(msg, raw) {
    this.chain = this.chain
      .then(async () => {
        if (this.closed || msg.seq <= this.lastSeq) return; // already sent (duplicate / overlap with replay)
        if (msg.seq > this.lastSeq + 1) await this.catchUp(msg.seq - 1); // fill a gap before this ball
        if (msg.seq > this.lastSeq) {
          this.send(raw);
          this.lastSeq = msg.seq;
        }
      })
      .catch((e) => console.error('[fan] deliver failed:', e.message));
  }

  deliverOther(raw) {
    if (!this.closed) this.send(raw);
  }

  close() {
    this.closed = true;
  }
}

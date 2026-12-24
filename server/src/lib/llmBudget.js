export function createBudget({ rpm, capacity = rpm, now = Date.now }) {
  let tokens = capacity;
  let last = now();
  let pausedUntil = 0;
  const refill = () => {
    const t = now();
    tokens = Math.min(capacity, tokens + ((t - last) * rpm) / 60000);
    last = t;
  };
  return {
    tryAcquire(minLeft = 1) {
      if (now() < pausedUntil) return false;
      refill();
      if (tokens < minLeft) return false;
      tokens -= 1;
      return true;
    },
    pause(ms) { pausedUntil = now() + ms; tokens = 0; last = now(); },
    isPaused: () => now() < pausedUntil,
    tokens() { refill(); return tokens; },
  };
}

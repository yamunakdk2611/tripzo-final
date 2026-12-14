import HttpError from "./HttpError.js";

const MAX_TRACKED = 10_000;

/**
 * Fixed-window limiter kept in this server process's memory. It resets on restart and is not shared
 * between instances, which is enough to stop one visitor running up AI costs on a single server.
 */
export function createRateLimiter({ limit, windowMs, message }) {
  const windows = new Map();

  return function consume(key) {
    const now = Date.now();
    if (windows.size >= MAX_TRACKED) {
      for (const [tracked, entry] of windows) {
        if (now - entry.startedAt >= windowMs) windows.delete(tracked);
      }
    }
    const entry = windows.get(key);
    if (!entry || now - entry.startedAt >= windowMs) {
      windows.set(key, { startedAt: now, count: 1 });
      return;
    }
    if (entry.count >= limit) {
      const minutes = Math.max(1, Math.ceil((entry.startedAt + windowMs - now) / 60_000));
      throw new HttpError(429, `${message} Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
    }
    entry.count += 1;
  };
}

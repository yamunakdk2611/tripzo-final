import HttpError from "./HttpError.js";

const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_TRACKED = 10_000;
const attempts = new Map();

function current(key, now) {
  const attempt = attempts.get(key);
  return attempt && now - attempt.startedAt < WINDOW_MS ? attempt : null;
}

/** Throws 429 once a key (ip + email) has failed too often within the window. */
export function assertLoginAllowed(key) {
  const attempt = current(key, Date.now());
  if (attempt && attempt.count >= MAX_ATTEMPTS) {
    throw new HttpError(429, "Too many sign-in attempts. Try again in 15 minutes.");
  }
}

export function recordLoginFailure(key) {
  const now = Date.now();
  if (attempts.size >= MAX_TRACKED) {
    for (const [tracked, attempt] of attempts) {
      if (now - attempt.startedAt >= WINDOW_MS) attempts.delete(tracked);
    }
  }
  const attempt = current(key, now);
  attempts.set(key, attempt ? { ...attempt, count: attempt.count + 1 } : { startedAt: now, count: 1 });
}

export function clearLoginFailures(key) {
  attempts.delete(key);
}

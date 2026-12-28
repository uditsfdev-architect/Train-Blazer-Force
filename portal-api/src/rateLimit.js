/** Simple in-memory login rate limit: 10 attempts per 15 minutes per IP. */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

const buckets = new Map();

export function checkLoginRateLimit(ip) {
  const key = ip || "unknown";
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || now - bucket.windowStart > WINDOW_MS) {
    bucket = { windowStart: now, count: 0 };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > MAX_ATTEMPTS) {
    return false;
  }
  return true;
}

export function resetLoginRateLimitForTests() {
  buckets.clear();
}
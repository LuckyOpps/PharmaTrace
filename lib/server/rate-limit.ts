interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const buckets = new Map<string, number[]>();
const MAX_BUCKETS = 2000;

function pruneBucket(key: string, windowMs: number, now: number): number[] {
  const existing = buckets.get(key) ?? [];
  const cutoff = now - windowMs;
  const fresh = existing.filter((ts) => ts > cutoff);
  if (fresh.length === 0) {
    buckets.delete(key);
  } else {
    buckets.set(key, fresh);
  }
  return fresh;
}

function enforceMemoryBound(windowMs: number, now: number): void {
  if (buckets.size <= MAX_BUCKETS) return;
  for (const key of buckets.keys()) {
    pruneBucket(key, windowMs, now);
    if (buckets.size <= MAX_BUCKETS * 0.75) break;
  }
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "unknown";
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  enforceMemoryBound(windowMs, now);
  const hits = pruneBucket(key, windowMs, now);

  if (hits.length >= limit) {
    const oldest = hits[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - hits.length),
    retryAfterSeconds: 0,
  };
}

export function recordRateLimitHit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  enforceMemoryBound(windowMs, now);
  const hits = pruneBucket(key, windowMs, now);
  hits.push(now);
  buckets.set(key, hits);

  const allowed = hits.length <= limit;
  const oldest = hits[0] ?? now;
  const retryAfterSeconds = allowed
    ? 0
    : Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));

  return {
    allowed,
    remaining: Math.max(0, limit - hits.length),
    retryAfterSeconds,
  };
}

export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

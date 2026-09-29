import "server-only";

// Rate limiter en memoria por clave (IP). Suficiente para una sola instancia.
const buckets = new Map<string, { count: number; reset: number }>();

export function rateLimit(key: string): boolean {
  const max = Number(process.env.RATE_LIMIT_MAX_REQUESTS ?? 5);
  const windowMs = Number(process.env.RATE_LIMIT_WINDOW_SECONDS ?? 60) * 1000;
  const now = Date.now();

  if (buckets.size > 5000) {
    for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k);
  }

  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  if (b.count >= max) return false;
  b.count++;
  return true;
}

export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "local";
}

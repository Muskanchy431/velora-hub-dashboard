import type { Express, Request, Response, NextFunction } from "express";

export function applySecurityHeaders(app: Express) {
  app.disable("x-powered-by");

  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader(
      "Content-Security-Policy",
      "frame-ancestors 'none'; object-src 'none'; base-uri 'self'"
    );

    const isHttps =
      req.secure ||
      String(req.headers["x-forwarded-proto"] ?? "")
        .split(",")
        .some(p => p.trim().toLowerCase() === "https");
    if (isHttps) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }

    next();
  });
}

type RateBucket = { count: number; resetAt: number };

const HEAVY_PATH_HINTS = [
  "dataset.preview",
  "dataset.confirm",
  "dataset.loadSample",
  "model.train",
  "intelligence.importSpreadsheet",
];

/**
 * Lightweight in-memory sliding-window rate limiter for Express / Vercel serverless API routes.
 */
export function createApiRateLimiter() {
  const buckets = new Map<string, RateBucket>();
  const WINDOW_MS = 60_000;
  const MAX_HEAVY_PER_WINDOW = 30;
  const MAX_STANDARD_PER_WINDOW = 600;

  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "HEAD" || req.method === "OPTIONS") {
      return next();
    }

    const now = Date.now();
    if (buckets.size > 5000) {
      for (const [k, v] of Array.from(buckets.entries())) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }

    const clientIp =
      String(req.headers["x-forwarded-for"] ?? "").split(",")[0]?.trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      "unknown";
    const pathText = req.originalUrl || req.url || "";
    const isHeavy = HEAVY_PATH_HINTS.some(hint => pathText.includes(hint));
    const limit = isHeavy ? MAX_HEAVY_PER_WINDOW : MAX_STANDARD_PER_WINDOW;
    const key = `${clientIp}:${isHeavy ? "heavy" : "std"}`;

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + WINDOW_MS };
    }
    bucket.count += 1;
    buckets.set(key, bucket);

    if (bucket.count > limit) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        error: {
          message: "Rate limit exceeded. Please wait before submitting another request.",
          code: "TOO_MANY_REQUESTS",
        },
      });
    }

    return next();
  };
}

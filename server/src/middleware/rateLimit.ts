import { createHmac, randomBytes } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

interface FixedWindowOptions {
  limit: number;
  windowMs: number;
  maxKeys?: number;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export function createFixedWindowLimiter({ limit, windowMs, maxKeys = 20_000 }: FixedWindowOptions) {
  const buckets = new Map<string, RateLimitBucket>();
  let callsSinceCleanup = 0;

  return {
    consume(key: string, now = Date.now()): RateLimitResult {
      callsSinceCleanup += 1;
      if (callsSinceCleanup >= 128) {
        for (const [candidate, bucket] of buckets) {
          if (bucket.resetAt <= now) buckets.delete(candidate);
        }
        callsSinceCleanup = 0;
      }

      let bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= now) {
        if (buckets.size >= maxKeys) {
          const oldestKey = buckets.keys().next().value;
          if (oldestKey !== undefined) buckets.delete(oldestKey);
        }
        bucket = { count: 0, resetAt: now + windowMs };
      }

      const allowed = bucket.count < limit;
      if (allowed) bucket.count += 1;
      buckets.delete(key);
      buckets.set(key, bucket);

      return {
        allowed,
        remaining: Math.max(0, limit - bucket.count),
        resetAt: bucket.resetAt,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      };
    },
  };
}

const identityHashKey = randomBytes(32);

function hashIdentity(scope: string, value: string): string {
  return createHmac("sha256", identityHashKey).update(`${scope}:${value}`).digest("hex");
}

function requestField(req: Request, field: string): string | null {
  if (typeof req.body !== "object" || req.body === null || !(field in req.body)) return null;
  const value = req.body[field];
  if (typeof value !== "string" || !value.trim()) return null;
  const normalized = field === "email" ? value.trim().toLowerCase() : value.trim();
  return normalized.slice(0, 512);
}

export function createAuthRateLimit(scope: string, field: "email" | "token" | "ip", limit: number, windowMs: number) {
  const store = createFixedWindowLimiter({ limit, windowMs });
  return (req: Request, res: Response, next: NextFunction): void => {
    const identity = (field === "ip" ? null : requestField(req, field)) ?? req.ip ?? req.socket.remoteAddress ?? "unknown";
    const result = store.consume(hashIdentity(scope, identity));
    res.setHeader("RateLimit-Limit", limit);
    res.setHeader("RateLimit-Remaining", result.remaining);
    res.setHeader("RateLimit-Reset", Math.ceil(result.resetAt / 1000));
    if (!result.allowed) {
      res.setHeader("Retry-After", result.retryAfterSeconds);
      res.status(429).json({ error: { code: "RATE_LIMITED", message: "Too many attempts. Please wait before trying again." } });
      return;
    }
    next();
  };
}

export const authenticatedMutationLimiter = createFixedWindowLimiter({ limit: 120, windowMs: 60_000 });

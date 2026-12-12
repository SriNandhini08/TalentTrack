import type { NextFunction, Request, Response } from 'express';

export interface RateLimitOptions {
  windowMs?: number;
  maxRequests?: number;
  maxEntries?: number;
  now?: () => number;
  keyForRequest?: (req: Request) => string;
}

interface RateLimitBucket {
  windowStartedAt: number;
  requestCount: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

export class BoundedRateLimiter {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(options: RateLimitOptions = {}) {
    this.windowMs = options.windowMs ?? 60_000;
    this.maxRequests = options.maxRequests ?? 10;
    this.maxEntries = options.maxEntries ?? 10_000;
    this.now = options.now ?? Date.now;
    if (this.windowMs <= 0 || this.maxRequests <= 0 || this.maxEntries <= 0) {
      throw new Error('Rate-limit settings must be positive.');
    }
  }

  consume(key: string): RateLimitDecision {
    const now = this.now();
    this.removeExpiredBuckets(now);
    const existing = this.buckets.get(key);

    if (existing && now - existing.windowStartedAt < this.windowMs) {
      if (existing.requestCount >= this.maxRequests) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil((this.windowMs - (now - existing.windowStartedAt)) / 1000)),
        };
      }
      existing.requestCount += 1;
      return { allowed: true, retryAfterSeconds: 0 };
    }

    if (!existing && this.buckets.size >= this.maxEntries) {
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(this.windowMs / 1000)) };
    }

    this.buckets.set(key, { windowStartedAt: now, requestCount: 1 });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  private removeExpiredBuckets(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (now - bucket.windowStartedAt >= this.windowMs) this.buckets.delete(key);
    }
  }
}

export function createRateLimitMiddleware(options: RateLimitOptions = {}) {
  const limiter = new BoundedRateLimiter(options);
  const keyForRequest = options.keyForRequest
    ?? ((req: Request) => req.ip || req.socket.remoteAddress || 'unknown');

  return (req: Request, res: Response, next: NextFunction): void => {
    const decision = limiter.consume(keyForRequest(req));
    if (!decision.allowed) {
      res.set('Retry-After', String(decision.retryAfterSeconds));
      res.status(429).json({ error: 'too_many_requests' });
      return;
    }
    next();
  };
}

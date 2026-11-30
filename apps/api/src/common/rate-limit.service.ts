import { Injectable, Logger } from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";

type Bucket = { count: number; resetAt: number };

export interface RateLimitState {
  count: number;
  limit: number;
  remaining: number;
  resetAt: number;
  degraded: boolean;
}

/**
 * Shared fixed-window counter.
 *
 * Backed by `RateLimitCounter` so the quota holds across restarts and replicas;
 * the in-memory map is only a degraded mode when the database write fails, so a
 * database hiccup cannot be turned into an open door. Used by the HTTP guard and
 * by non-decorator limits (public review photo uploads).
 */
@Injectable()
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);
  private readonly fallback = new Map<string, Bucket>();
  private sweeps = 0;

  constructor(private readonly prisma: PrismaService) {}

  async hit(rawKey: string, limit: number, windowMs: number): Promise<RateLimitState> {
    const key = rawKey.slice(0, 200);
    const now = Date.now();
    const windowStart = new Date(Math.floor(now / windowMs) * windowMs);
    const expiresAt = new Date(windowStart.getTime() + windowMs);

    try {
      const row = await this.prisma.rateLimitCounter.upsert({
        where: { key_windowStart: { key, windowStart } },
        create: { key, windowStart, count: 1, expiresAt },
        update: { count: { increment: 1 } },
        select: { count: true, expiresAt: true },
      });
      this.sweeps += 1;
      if (this.sweeps % 50 === 0) {
        await this.prisma.rateLimitCounter
          .deleteMany({ where: { expiresAt: { lt: new Date(now - windowMs) } } })
          .catch(() => undefined);
      }
      return {
        count: row.count,
        limit,
        remaining: Math.max(0, limit - row.count),
        resetAt: row.expiresAt.getTime(),
        degraded: false,
      };
    } catch (error) {
      this.logger.warn(`rate limit store unavailable, using in-memory fallback: ${(error as Error).message}`);
      return { ...this.hitFallback(key, now, windowMs, expiresAt.getTime()), limit, degraded: true };
    }
  }

  private hitFallback(key: string, now: number, windowMs: number, resetAt: number) {
    const entry = this.fallback.get(key);
    if (!entry || entry.resetAt <= now) {
      const fresh = { count: 1, resetAt: resetAt > now ? resetAt : now + windowMs };
      this.fallback.set(key, fresh);
      return { count: 1, remaining: 0, resetAt: fresh.resetAt };
    }
    entry.count += 1;
    return { count: entry.count, remaining: 0, resetAt: entry.resetAt };
  }
}

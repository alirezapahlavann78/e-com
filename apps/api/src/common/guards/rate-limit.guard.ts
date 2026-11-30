import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";

import { RateLimitService } from "../rate-limit.service";
import { RATE_LIMIT_KEY } from "../decorators/rate-limit.decorator";

/**
 * Applies `@RateLimit(limit, windowMs)` on top of the shared Postgres-backed
 * counter (`RateLimitService`). Only annotated routes are counted, keeping the
 * read-heavy catalog endpoints free of extra writes.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly limiter: RateLimitService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const config = this.reflector.getAllAndOverride<{ limit: number; windowMs: number } | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!config) return true;

    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();
    const forwarded =
      typeof request.headers["x-forwarded-for"] === "string" ? request.headers["x-forwarded-for"].split(",")[0]?.trim() : undefined;
    const ip = forwarded || request.ip || "unknown";
    const route = `${context.getClass().name}.${context.getHandler().name}`;
    const state = await this.limiter.hit(`${route}:${ip}`, config.limit, config.windowMs);

    if (typeof response?.setHeader === "function") {
      response.setHeader("x-ratelimit-limit", String(config.limit));
      response.setHeader("x-ratelimit-remaining", String(state.remaining));
      response.setHeader("x-ratelimit-reset", String(Math.ceil(state.resetAt / 1000)));
    }

    if (state.count > config.limit) {
      const retryAfter = Math.max(1, Math.ceil((state.resetAt - Date.now()) / 1000));
      if (typeof response?.setHeader === "function") response.setHeader("retry-after", String(retryAfter));
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          code: "RATE_LIMITED",
          message: `Too many requests. Try again in ${retryAfter} second(s).`,
          retryAfterSeconds: retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}

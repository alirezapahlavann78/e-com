import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthGuard } from "@nestjs/passport";

import { IS_PUBLIC_KEY } from "../decorators/public.decorator";

@Injectable()
export class JwtAuthGuard extends AuthGuard("jwt") implements CanActivate {
  constructor(private reflector: Reflector) {
    super();
  }

  /**
   * Public routes stay public, but a valid `Authorization` header is still
   * honoured — and awaited. Cart, checkout and review-submit are `@Public()` and
   * read `@CurrentUser()`: skipping passport there silently turned every
   * logged-in shopper into a guest (guest cart, no order history, no saved
   * address). A missing/expired token on a public route continues as a guest.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest();
    const hasToken = Boolean(request?.headers?.authorization);

    if (!isPublic) {
      const result = super.canActivate(context);
      return result instanceof Promise ? await result : (result as boolean);
    }
    if (!hasToken) return true;

    try {
      // Must be awaited: the handler reads `req.user` right after this guard.
      await Promise.resolve(super.canActivate(context));
    } catch {
      // Bad/expired token on a public route simply means "treat me as a guest".
    }
    return true;
  }
}

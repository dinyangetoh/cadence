import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";

import { COOKIE_ACCESS } from "./auth.constants";
import { AuthService } from "./AuthService";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const h = req.headers.authorization;
    let token: string | undefined;
    if (h?.startsWith("Bearer ")) token = h.slice(7);
    if (!token) token = req.cookies?.[COOKIE_ACCESS];
    if (!token) throw new UnauthorizedException("Not authenticated");
    req.user = await this.auth.validateAccessToken(token);
    return true;
  }
}

import type { ExecutionContext } from "@nestjs/common";

import type { AuthUser } from "../auth/AuthService";

export function mockUser(): AuthUser {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    email: "user@example.com",
    password_hash: "hash",
  };
}

export function jwtGuardThatSetsUser(user: AuthUser) {
  return {
    canActivate(ctx: ExecutionContext): boolean {
      const req = ctx.switchToHttp().getRequest();
      req.user = user;
      return true;
    },
  };
}

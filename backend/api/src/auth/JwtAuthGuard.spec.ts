import { UnauthorizedException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";

import type { AuthUser } from "./AuthService";
import { AuthService } from "./AuthService";
import { COOKIE_ACCESS } from "./auth.constants";
import { JwtAuthGuard } from "./JwtAuthGuard";

function ctx(req: Partial<{ headers: Record<string, string>; cookies: Record<string, string> }>) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        headers: req.headers ?? {},
        cookies: req.cookies ?? {},
      }),
    }),
  } as ExecutionContext;
}

describe("JwtAuthGuard", () => {
  const user: AuthUser = {
    id: "u1",
    email: "a@b.com",
    password_hash: "h",
  };

  it("accepts Bearer token", async () => {
    const auth = { validateAccessToken: jest.fn().mockResolvedValue(user) } as unknown as AuthService;
    const guard = new JwtAuthGuard(auth);
    const c = ctx({ headers: { authorization: "Bearer tok" } });
    await expect(guard.canActivate(c)).resolves.toBe(true);
    expect(auth.validateAccessToken).toHaveBeenCalledWith("tok");
  });

  it("accepts cookie token", async () => {
    const auth = { validateAccessToken: jest.fn().mockResolvedValue(user) } as unknown as AuthService;
    const guard = new JwtAuthGuard(auth);
    const c = ctx({ cookies: { [COOKIE_ACCESS]: "from-cookie" } });
    await guard.canActivate(c);
    expect(auth.validateAccessToken).toHaveBeenCalledWith("from-cookie");
  });

  it("rejects when no token", async () => {
    const auth = { validateAccessToken: jest.fn() } as unknown as AuthService;
    const guard = new JwtAuthGuard(auth);
    await expect(guard.canActivate(ctx({}))).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("rejects when validateAccessToken throws", async () => {
    const auth = {
      validateAccessToken: jest.fn().mockRejectedValue(new UnauthorizedException("bad")),
    } as unknown as AuthService;
    const guard = new JwtAuthGuard(auth);
    await expect(
      guard.canActivate(ctx({ headers: { authorization: "Bearer x" } })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

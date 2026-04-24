import { ConfigService } from "@nestjs/config";
import type { Response } from "express";

import { COOKIE_ACCESS, COOKIE_REFRESH } from "./auth.constants";
import { CookieAuthService } from "./CookieAuthService";

function makeConfig(partial: Record<string, unknown> = {}) {
  return {
    get: (k: string) => partial[k],
    getOrThrow: (k: string) => {
      const m: Record<string, number> = {
        accessTokenExpireMinutes: 15,
        refreshTokenExpireDays: 7,
      };
      if (k in partial) return partial[k];
      const v = m[k];
      if (v === undefined) throw new Error(k);
      return v;
    },
  } as unknown as ConfigService;
}

describe("CookieAuthService", () => {
  const OLD_ENV = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = OLD_ENV;
  });

  it("setAuthCookies sets both cookies with httpOnly", () => {
    const res = { cookie: jest.fn(), clearCookie: jest.fn() } as unknown as Response;
    const cookies = new CookieAuthService(makeConfig({ authCookieSecure: false, authCookieSameSite: "lax" }));
    cookies.setAuthCookies(res, "access-val", "refresh-val");
    expect(res.cookie).toHaveBeenCalledWith(
      COOKIE_ACCESS,
      "access-val",
      expect.objectContaining({ httpOnly: true, path: "/" }),
    );
    expect(res.cookie).toHaveBeenCalledWith(
      COOKIE_REFRESH,
      "refresh-val",
      expect.objectContaining({ httpOnly: true, path: "/" }),
    );
  });

  it("clearAuthCookies clears both", () => {
    const res = { cookie: jest.fn(), clearCookie: jest.fn() } as unknown as Response;
    const cookies = new CookieAuthService(makeConfig({ authCookieSecure: false }));
    cookies.clearAuthCookies(res);
    expect(res.clearCookie).toHaveBeenCalledWith(COOKIE_ACCESS, expect.any(Object));
    expect(res.clearCookie).toHaveBeenCalledWith(COOKIE_REFRESH, expect.any(Object));
  });

  it("uses secure cookies in production", () => {
    process.env.NODE_ENV = "production";
    const res = { cookie: jest.fn(), clearCookie: jest.fn() } as unknown as Response;
    const cookies = new CookieAuthService(makeConfig({ authCookieSecure: false }));
    cookies.setAuthCookies(res, "a", "r");
    expect(res.cookie).toHaveBeenCalledWith(
      COOKIE_ACCESS,
      "a",
      expect.objectContaining({ secure: true }),
    );
  });

  it("respects sameSite strict", () => {
    const res = { cookie: jest.fn(), clearCookie: jest.fn() } as unknown as Response;
    const cookies = new CookieAuthService(
      makeConfig({ authCookieSecure: false, authCookieSameSite: "strict" }),
    );
    cookies.setAuthCookies(res, "a", "r");
    expect(res.cookie).toHaveBeenCalledWith(
      COOKIE_ACCESS,
      "a",
      expect.objectContaining({ sameSite: "strict" }),
    );
  });

  it("respects sameSite none", () => {
    const res = { cookie: jest.fn(), clearCookie: jest.fn() } as unknown as Response;
    const cookies = new CookieAuthService(
      makeConfig({ authCookieSecure: true, authCookieSameSite: "none" }),
    );
    cookies.setAuthCookies(res, "a", "r");
    expect(res.cookie).toHaveBeenCalledWith(
      COOKIE_ACCESS,
      "a",
      expect.objectContaining({ sameSite: "none" }),
    );
  });
});

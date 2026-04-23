import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Response } from "express";

import { COOKIE_ACCESS, COOKIE_REFRESH } from "./auth.constants";

@Injectable()
export class CookieAuthService {
  constructor(private readonly config: ConfigService) {}

  private cookieFlags(): { secure: boolean; sameSite: "strict" | "lax" | "none" } {
    const secure =
      this.config.get<boolean>("authCookieSecure") === true ||
      process.env.NODE_ENV === "production";
    const raw = this.config.get<string>("authCookieSameSite") ?? "lax";
    const sameSite = raw === "none" ? "none" : raw === "strict" ? "strict" : "lax";
    return { secure, sameSite };
  }

  setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
    const { secure, sameSite } = this.cookieFlags();
    const accessMax = this.config.getOrThrow<number>("accessTokenExpireMinutes") * 60;
    const refreshMax = this.config.getOrThrow<number>("refreshTokenExpireDays") * 86400;
    res.cookie(COOKIE_ACCESS, accessToken, {
      maxAge: accessMax * 1000,
      httpOnly: true,
      secure,
      sameSite,
      path: "/",
    });
    res.cookie(COOKIE_REFRESH, refreshToken, {
      maxAge: refreshMax * 1000,
      httpOnly: true,
      secure,
      sameSite,
      path: "/",
    });
  }

  clearAuthCookies(res: Response): void {
    const { secure, sameSite } = this.cookieFlags();
    res.clearCookie(COOKIE_ACCESS, { path: "/", secure, sameSite });
    res.clearCookie(COOKIE_REFRESH, { path: "/", secure, sameSite });
  }
}

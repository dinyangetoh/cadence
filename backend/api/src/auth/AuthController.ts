import { Body, Controller, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { IsEmail, IsOptional, IsString, MinLength } from "class-validator";

import { AuthService } from "./AuthService";
import { COOKIE_REFRESH } from "./auth.constants";
import { CookieAuthService } from "./CookieAuthService";

class SignupBodyDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;
}

class RefreshBodyDto {
  @IsOptional()
  @IsString()
  refresh_token?: string | null;
}

@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly cookies: CookieAuthService,
  ) {}

  @Post("signup")
  async signup(
    @Body() body: SignupBodyDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.auth.signup(body.email, body.password);
    this.cookies.setAuthCookies(res, out.access_token, out.refresh_token);
    return out;
  }

  @Post("token")
  async token(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const username = String(req.body?.username ?? "");
    const password = String(req.body?.password ?? "");
    const out = await this.auth.login(username, password);
    this.cookies.setAuthCookies(res, out.access_token, out.refresh_token);
    return out;
  }

  @Post("refresh")
  async refresh(
    @Body() body: RefreshBodyDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const raw = body.refresh_token ?? req.cookies?.[COOKIE_REFRESH];
    const out = await this.auth.refresh(raw ?? undefined);
    this.cookies.setAuthCookies(res, out.access_token, out.refresh_token);
    return out;
  }

  @Post("logout")
  logout(@Res({ passthrough: true }) res: Response) {
    this.cookies.clearAuthCookies(res);
    return { ok: true };
  }
}

import { Controller, Get, Post, Query, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";

import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { GoogleCalendarOAuthService } from "./GoogleCalendarOAuthService";

@Controller("calendar")
export class CalendarController {
  constructor(private readonly googleOauth: GoogleCalendarOAuthService) {}

  @Post("google/start")
  @UseGuards(JwtAuthGuard)
  googleStart(@CurrentUser() user: AuthUser) {
    return this.googleOauth.buildAuthorizeUrl(user.id);
  }

  @Get("google/callback")
  googleCallback(
    @Query("code") code: string,
    @Query("state") state: string,
    @Res() res: Response,
  ): Promise<void> {
    return this.googleOauth.handleCallback(code, state, res);
  }
}

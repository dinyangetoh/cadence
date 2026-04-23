import {
  Controller,
  Get,
  Post,
  Query,
  Res,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { HttpService } from "@nestjs/axios";
import { Inject } from "@nestjs/common";
import { Response } from "express";
import { randomBytes } from "crypto";
import { firstValueFrom } from "rxjs";
import * as querystring from "querystring";
import type Redis from "ioredis";

import { AiBackendService } from "../ai-backend/AiBackendService";
import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { PrismaService } from "../common/libs/prisma/PrismaService";
import { REDIS } from "../common/redis/RedisModule";

@Controller("calendar")
export class CalendarController {
  constructor(
    private readonly config: ConfigService,
    private readonly http: HttpService,
    private readonly prisma: PrismaService,
    private readonly ai: AiBackendService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @Post("google/start")
  @UseGuards(JwtAuthGuard)
  async googleStart(@CurrentUser() user: AuthUser) {
    const clientId = this.config.get<string>("googleOauthClientId") ?? "";
    const clientSecret = this.config.get<string>("googleOauthClientSecret") ?? "";
    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException("Google Calendar OAuth is not configured");
    }
    const state = randomBytes(24).toString("base64url");
    await this.redis.set(
      `cal_oauth:${state}`,
      JSON.stringify({ sub: user.id }),
      "EX",
      600,
    );
    const redirectUri = this.config.getOrThrow<string>("googleOauthRedirectUri");
    const q = querystring.stringify({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "https://www.googleapis.com/auth/calendar.readonly",
      access_type: "offline",
      prompt: "consent",
      state,
    });
    return { url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` };
  }

  @Get("google/callback")
  async googleCallback(
    @Query("code") code: string,
    @Query("state") state: string,
    @Res() res: Response,
  ): Promise<void> {
    const raw = await this.redis.get(`cal_oauth:${state}`);
    if (!raw) {
      res.status(400).json({ detail: "Invalid or expired OAuth state" });
      return;
    }
    await this.redis.del(`cal_oauth:${state}`);
    let userId: string;
    try {
      userId = String((JSON.parse(raw) as { sub: string }).sub);
    } catch {
      res.status(400).json({ detail: "Invalid OAuth state payload" });
      return;
    }
    const redirectUri = this.config.getOrThrow<string>("googleOauthRedirectUri");
    let tokens: Record<string, unknown>;
    try {
      const form = querystring.stringify({
        code,
        client_id: this.config.getOrThrow<string>("googleOauthClientId"),
        client_secret: this.config.getOrThrow<string>("googleOauthClientSecret"),
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      });
      const { data } = await firstValueFrom(
        this.http.post<Record<string, unknown>>("https://oauth2.googleapis.com/token", form, {
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          timeout: 30_000,
        }),
      );
      tokens = data;
    } catch {
      res.status(502).json({ detail: "Google token exchange failed" });
      return;
    }
    const refresh = tokens.refresh_token;
    if (!refresh || typeof refresh !== "string") {
      res.status(400).json({
        detail:
          "No refresh token returned. Remove Cadence from Google Account permissions and try again.",
      });
      return;
    }
    const fernetKey = this.config.get<string>("calendarFernetKey") ?? "";
    const sealed = fernetKey
      ? await this.ai.sealCalendarToken(refresh)
      : refresh;
    const existing = await this.prisma.calendarConnection.findFirst({
      where: { user_id: userId, provider: "google" },
    });
    if (existing) {
      await this.prisma.calendarConnection.update({
        where: { id: existing.id },
        data: { refresh_token_encrypted: sealed },
      });
    } else {
      await this.prisma.calendarConnection.create({
        data: {
          user_id: userId,
          provider: "google",
          refresh_token_encrypted: sealed,
        },
      });
    }
    const ok = this.config.getOrThrow<string>("calendarOauthSuccessRedirect");
    res.redirect(302, ok);
  }
}

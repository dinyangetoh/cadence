import { HttpService } from "@nestjs/axios";
import { Inject, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomBytes } from "crypto";
import type { Response } from "express";
import type Redis from "ioredis";
import * as querystring from "querystring";
import { firstValueFrom } from "rxjs";

import { AiBackendService } from "../ai-backend/AiBackendService";
import { REDIS } from "../common/redis/RedisModule";
import { CalendarConnectionRepository } from "./CalendarConnectionRepository";

@Injectable()
export class GoogleCalendarOAuthService {
  constructor(
    private readonly config: ConfigService,
    private readonly http: HttpService,
    private readonly connections: CalendarConnectionRepository,
    private readonly ai: AiBackendService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async buildAuthorizeUrl(userId: string) {
    const clientId = this.config.get<string>("googleOauthClientId") ?? "";
    const clientSecret = this.config.get<string>("googleOauthClientSecret") ?? "";
    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException("Google Calendar OAuth is not configured");
    }
    const state = randomBytes(24).toString("base64url");
    await this.redis.set(`cal_oauth:${state}`, JSON.stringify({ sub: userId }), "EX", 600);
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

  async handleCallback(code: string, state: string, res: Response): Promise<void> {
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
    const sealed = fernetKey ? await this.ai.sealCalendarToken(refresh) : refresh;
    const existing = await this.connections.findGoogleForUser(userId);
    if (existing) {
      await this.connections.updateRefreshToken(existing.id, sealed);
    } else {
      await this.connections.createGoogle(userId, sealed);
    }
    const ok = this.config.getOrThrow<string>("calendarOauthSuccessRedirect");
    res.redirect(302, ok);
  }
}

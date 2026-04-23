import {
  BadRequestException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as argon2 from "argon2";
import { randomBytes } from "crypto";
import type Redis from "ioredis";

import { PrismaService } from "../common/libs/prisma/PrismaService";
import { REDIS } from "../common/redis/RedisModule";
import { CookieAuthService } from "./CookieAuthService";
import { JwtTokenService } from "./JwtTokenService";

export type AuthUser = {
  id: string;
  email: string;
  password_hash: string;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtTokenService,
    private readonly cookies: CookieAuthService,
    private readonly config: ConfigService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  private refreshKey(userId: string): string {
    return `refresh:${userId}`;
  }

  async registerRefreshSession(userId: string): Promise<{ jti: string }> {
    const jti = randomBytes(12).toString("base64url");
    const key = this.refreshKey(userId);
    await this.redis.sadd(key, jti);
    await this.redis.expire(key, this.config.getOrThrow<number>("refreshTokenExpireDays") * 86400);
    return { jti };
  }

  async rotateRefreshSession(userId: string, oldJti: string): Promise<{ jti: string }> {
    const key = this.refreshKey(userId);
    const ok = await this.redis.sismember(key, oldJti);
    if (!ok) throw new UnauthorizedException("Refresh revoked");
    await this.redis.srem(key, oldJti);
    return this.registerRefreshSession(userId);
  }

  async signup(email: string, password: string) {
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new BadRequestException("Email already registered");
    const password_hash = await argon2.hash(password);
    const user = await this.prisma.user.create({
      data: {
        email,
        password_hash,
        settings: { create: {} },
      },
    });
    const { jti } = await this.registerRefreshSession(user.id);
    return {
      access_token: this.jwt.createAccessToken(user.id),
      refresh_token: this.jwt.createRefreshToken(user.id, jti),
      token_type: "bearer" as const,
    };
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new UnauthorizedException("Invalid credentials");
    try {
      await argon2.verify(user.password_hash, password);
    } catch {
      throw new UnauthorizedException("Invalid credentials");
    }
    const { jti } = await this.registerRefreshSession(user.id);
    return {
      access_token: this.jwt.createAccessToken(user.id),
      refresh_token: this.jwt.createRefreshToken(user.id, jti),
      token_type: "bearer" as const,
    };
  }

  async refresh(refreshToken: string | undefined) {
    if (!refreshToken) throw new UnauthorizedException("Missing refresh token");
    let uid: string;
    let jti: string;
    try {
      const p = this.jwt.decodeRefresh(refreshToken);
      uid = p.sub;
      jti = p.jti;
    } catch {
      throw new UnauthorizedException("Invalid refresh token");
    }
    const { jti: newJti } = await this.rotateRefreshSession(uid, jti);
    return {
      access_token: this.jwt.createAccessToken(uid),
      refresh_token: this.jwt.createRefreshToken(uid, newJti),
      token_type: "bearer" as const,
    };
  }

  async validateAccessToken(token: string): Promise<AuthUser> {
    let sub: string;
    try {
      sub = this.jwt.decodeAccess(token).sub;
    } catch {
      throw new UnauthorizedException("Invalid token");
    }
    const user = await this.prisma.user.findUnique({ where: { id: sub } });
    if (!user) throw new UnauthorizedException("User not found");
    return user;
  }
}

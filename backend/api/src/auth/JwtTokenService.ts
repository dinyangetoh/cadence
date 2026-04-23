import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as jwt from "jsonwebtoken";

@Injectable()
export class JwtTokenService {
  constructor(private readonly config: ConfigService) {}

  createAccessToken(userId: string): string {
    const now = Math.floor(Date.now() / 1000);
    return jwt.sign(
      {
        sub: userId,
        iss: this.config.getOrThrow<string>("jwtIssuer"),
        iat: now,
        exp: now + this.config.getOrThrow<number>("accessTokenExpireMinutes") * 60,
      },
      this.config.getOrThrow<string>("jwtSecret"),
    );
  }

  createRefreshToken(userId: string, jti: string): string {
    const now = Math.floor(Date.now() / 1000);
    return jwt.sign(
      {
        sub: userId,
        jti,
        iss: this.config.getOrThrow<string>("jwtIssuer"),
        iat: now,
        typ: "refresh",
        exp: now + this.config.getOrThrow<number>("refreshTokenExpireDays") * 86400,
      },
      this.config.getOrThrow<string>("jwtSecret"),
    );
  }

  decodeAccess(token: string): { sub: string } {
    const p = jwt.verify(token, this.config.getOrThrow<string>("jwtSecret")) as jwt.JwtPayload;
    if (p.typ === "refresh") throw new Error("wrong token type");
    if (!p.sub || typeof p.sub !== "string") throw new Error("no sub");
    return { sub: p.sub };
  }

  decodeRefresh(token: string): { sub: string; jti: string } {
    const p = jwt.verify(token, this.config.getOrThrow<string>("jwtSecret")) as jwt.JwtPayload;
    if (p.typ !== "refresh") throw new Error("not refresh");
    if (!p.sub || typeof p.sub !== "string") throw new Error("no sub");
    if (!p.jti || typeof p.jti !== "string") throw new Error("no jti");
    return { sub: p.sub, jti: p.jti };
  }
}

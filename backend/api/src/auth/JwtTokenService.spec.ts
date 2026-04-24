import { ConfigService } from "@nestjs/config";

import { JwtTokenService } from "./JwtTokenService";

function svc() {
  const config = {
    getOrThrow: (k: string) => {
      const m: Record<string, string | number> = {
        jwtSecret: "test-secret-at-least-32-characters-long!!",
        jwtIssuer: "cadence-test",
        accessTokenExpireMinutes: 15,
        refreshTokenExpireDays: 7,
      };
      const v = m[k];
      if (v === undefined) throw new Error(k);
      return v;
    },
  } as unknown as ConfigService;
  return new JwtTokenService(config);
}

describe("JwtTokenService", () => {
  it("creates access token decodable by decodeAccess", () => {
    const jwt = svc();
    const t = jwt.createAccessToken("user-1");
    expect(jwt.decodeAccess(t).sub).toBe("user-1");
  });

  it("creates refresh token decodable by decodeRefresh", () => {
    const jwt = svc();
    const t = jwt.createRefreshToken("user-2", "jti-abc");
    expect(jwt.decodeRefresh(t)).toEqual({ sub: "user-2", jti: "jti-abc" });
  });

  it("decodeAccess rejects refresh token", () => {
    const jwt = svc();
    const refresh = jwt.createRefreshToken("u", "j");
    expect(() => jwt.decodeAccess(refresh)).toThrow();
  });

  it("decodeRefresh rejects access token", () => {
    const jwt = svc();
    const access = jwt.createAccessToken("u");
    expect(() => jwt.decodeRefresh(access)).toThrow();
  });

  it("decodeAccess rejects tampered token", () => {
    const jwt = svc();
    const t = jwt.createAccessToken("u");
    const bad = `${t.slice(0, -4)}xxxx`;
    expect(() => jwt.decodeAccess(bad)).toThrow();
  });
});

import { BadRequestException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as argon2 from "argon2";

import { AuthService } from "./AuthService";

jest.mock("argon2", () => ({
  hash: jest.fn().mockResolvedValue("hashed-password"),
  verify: jest.fn(),
}));
import { CookieAuthService } from "./CookieAuthService";
import { JwtTokenService } from "./JwtTokenService";

describe("AuthService", () => {
  const redis = {
    sadd: jest.fn().mockResolvedValue(1),
    expire: jest.fn().mockResolvedValue(1),
    sismember: jest.fn().mockResolvedValue(1),
    srem: jest.fn().mockResolvedValue(1),
  };

  const prisma = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  };

  const jwt = {
    createAccessToken: jest.fn().mockReturnValue("access"),
    createRefreshToken: jest.fn().mockReturnValue("refresh"),
    decodeRefresh: jest.fn(),
    decodeAccess: jest.fn(),
  };

  const cookies = {} as CookieAuthService;

  const config = {
    getOrThrow: (k: string) => {
      if (k === "refreshTokenExpireDays") return 7;
      throw new Error(k);
    },
  } as unknown as ConfigService;

  function svc() {
    return new AuthService(
      prisma as never,
      jwt as unknown as JwtTokenService,
      cookies,
      config,
      redis as never,
    );
  }

  beforeEach(() => {
    jest.clearAllMocks();
    (argon2.verify as jest.Mock).mockReset();
  });

  it("signup rejects duplicate email", async () => {
    prisma.user.findUnique.mockResolvedValue({ id: "1" });
    await expect(svc().signup("a@b.com", "password12")).rejects.toBeInstanceOf(BadRequestException);
  });

  it("signup creates user and returns tokens", async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: "new-id", email: "a@b.com", password_hash: "h" });
    const out = await svc().signup("a@b.com", "longpassword");
    expect(out.access_token).toBe("access");
    expect(prisma.user.create).toHaveBeenCalled();
    expect(redis.sadd).toHaveBeenCalled();
  });

  it("login rejects unknown user", async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(svc().login("x@y.com", "password12")).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("login returns tokens on valid password", async () => {
    (argon2.verify as jest.Mock).mockResolvedValue(true);
    prisma.user.findUnique.mockResolvedValue({
      id: "u1",
      email: "x@y.com",
      password_hash: "stored",
    });
    const out = await svc().login("x@y.com", "password12");
    expect(out.access_token).toBe("access");
  });

  it("login rejects on verify failure", async () => {
    (argon2.verify as jest.Mock).mockRejectedValue(new Error("bad"));
    prisma.user.findUnique.mockResolvedValue({
      id: "u1",
      email: "x@y.com",
      password_hash: "stored",
    });
    await expect(svc().login("x@y.com", "wrong")).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("refresh rejects missing token", async () => {
    await expect(svc().refresh(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("refresh rotates session", async () => {
    jwt.decodeRefresh.mockReturnValue({ sub: "u1", jti: "old" });
    const out = await svc().refresh("rt");
    expect(out.access_token).toBe("access");
    expect(redis.srem).toHaveBeenCalledWith("refresh:u1", "old");
  });

  it("refresh rejects invalid jti", async () => {
    jwt.decodeRefresh.mockReturnValue({ sub: "u1", jti: "old" });
    redis.sismember.mockResolvedValueOnce(0);
    await expect(svc().refresh("rt")).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("refresh rejects invalid decode", async () => {
    jwt.decodeRefresh.mockImplementation(() => {
      throw new Error("bad");
    });
    await expect(svc().refresh("rt")).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("validateAccessToken loads user", async () => {
    jwt.decodeAccess.mockReturnValue({ sub: "u1" });
    prisma.user.findUnique.mockResolvedValue({
      id: "u1",
      email: "e@e.com",
      password_hash: "h",
    });
    const u = await svc().validateAccessToken("tok");
    expect(u.id).toBe("u1");
  });

  it("validateAccessToken rejects missing user", async () => {
    jwt.decodeAccess.mockReturnValue({ sub: "u1" });
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(svc().validateAccessToken("tok")).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("validateAccessToken rejects invalid decode", async () => {
    jwt.decodeAccess.mockImplementation(() => {
      throw new Error("bad");
    });
    await expect(svc().validateAccessToken("tok")).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

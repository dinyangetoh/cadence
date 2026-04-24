import { HttpService } from "@nestjs/axios";
import { ConfigService } from "@nestjs/config";
import { ServiceUnavailableException } from "@nestjs/common";
import type { Response } from "express";
import { of, throwError } from "rxjs";

import { AiBackendService } from "../ai-backend/AiBackendService";
import { CalendarConnectionRepository } from "./CalendarConnectionRepository";
import { GoogleCalendarOAuthService } from "./GoogleCalendarOAuthService";

describe("GoogleCalendarOAuthService", () => {
  const redis = { set: jest.fn(), get: jest.fn(), del: jest.fn() };
  const http = { post: jest.fn() };
  const connections = {
    findGoogleForUser: jest.fn(),
    updateRefreshToken: jest.fn(),
    createGoogle: jest.fn(),
  };
  const ai = { sealCalendarToken: jest.fn() };

  const baseConfig = {
    get: jest.fn(),
    getOrThrow: jest.fn((k: string) => {
      const m: Record<string, string> = {
        googleOauthRedirectUri: "http://localhost/cb",
        googleOauthClientId: "cid",
        googleOauthClientSecret: "sec",
        calendarOauthSuccessRedirect: "http://app/ok",
      };
      const v = m[k];
      if (!v) throw new Error(`missing ${k}`);
      return v;
    }),
  } as unknown as ConfigService;

  beforeEach(() => {
    jest.clearAllMocks();
    redis.set.mockResolvedValue("OK");
    redis.get.mockResolvedValue(null);
    redis.del.mockResolvedValue(1);
    (baseConfig.get as jest.Mock).mockImplementation((k: string) => {
      if (k === "googleOauthClientId") return "cid";
      if (k === "googleOauthClientSecret") return "sec";
      if (k === "calendarFernetKey") return "";
      return "";
    });
  });

  function svc() {
    return new GoogleCalendarOAuthService(
      baseConfig,
      http as unknown as HttpService,
      connections as unknown as CalendarConnectionRepository,
      ai as unknown as AiBackendService,
      redis as never,
    );
  }

  it("buildAuthorizeUrl throws when oauth not configured", async () => {
    (baseConfig.get as jest.Mock).mockReturnValue("");
    await expect(svc().buildAuthorizeUrl("u1")).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("buildAuthorizeUrl stores state in redis", async () => {
    (baseConfig.get as jest.Mock).mockImplementation((k: string) => {
      if (k === "googleOauthClientId" || k === "googleOauthClientSecret") return "x";
      return "";
    });
    const out = await svc().buildAuthorizeUrl("u1");
    expect(out.url).toContain("accounts.google.com");
    expect(redis.set).toHaveBeenCalled();
  });

  it("handleCallback rejects invalid state", async () => {
    redis.get.mockResolvedValue(null);
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() } as unknown as Response;
    await svc().handleCallback("code", "state", res);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it("handleCallback rejects bad state json", async () => {
    redis.get.mockResolvedValue("not-json");
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() } as unknown as Response;
    await svc().handleCallback("code", "state", res);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it("handleCallback handles token exchange failure", async () => {
    redis.get.mockResolvedValue(JSON.stringify({ sub: "u1" }));
    http.post.mockReturnValue(throwError(() => new Error("fail")));
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() } as unknown as Response;
    await svc().handleCallback("code", "state", res);
    expect(res.status).toHaveBeenCalledWith(502);
  });

  it("handleCallback requires refresh_token", async () => {
    redis.get.mockResolvedValue(JSON.stringify({ sub: "u1" }));
    http.post.mockReturnValue(of({ data: { access_token: "a" } }));
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() } as unknown as Response;
    await svc().handleCallback("code", "state", res);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it("handleCallback creates connection without fernet", async () => {
    redis.get.mockResolvedValue(JSON.stringify({ sub: "u1" }));
    http.post.mockReturnValue(of({ data: { refresh_token: "rt" } }));
    connections.findGoogleForUser.mockResolvedValue(null);
    const res = { redirect: jest.fn() } as unknown as Response;
    await svc().handleCallback("code", "state", res);
    expect(connections.createGoogle).toHaveBeenCalledWith("u1", "rt");
    expect(res.redirect).toHaveBeenCalledWith(302, "http://app/ok");
  });

  it("handleCallback updates existing connection", async () => {
    redis.get.mockResolvedValue(JSON.stringify({ sub: "u1" }));
    http.post.mockReturnValue(of({ data: { refresh_token: "rt" } }));
    connections.findGoogleForUser.mockResolvedValue({ id: "conn1" });
    const res = { redirect: jest.fn() } as unknown as Response;
    await svc().handleCallback("code", "state", res);
    expect(connections.updateRefreshToken).toHaveBeenCalledWith("conn1", "rt");
  });

  it("handleCallback seals when fernet key set", async () => {
    (baseConfig.get as jest.Mock).mockImplementation((k: string) => {
      if (k === "googleOauthClientId" || k === "googleOauthClientSecret") return "x";
      if (k === "calendarFernetKey") return "key";
      return "";
    });
    redis.get.mockResolvedValue(JSON.stringify({ sub: "u1" }));
    http.post.mockReturnValue(of({ data: { refresh_token: "rt" } }));
    ai.sealCalendarToken.mockResolvedValue("sealed");
    connections.findGoogleForUser.mockResolvedValue(null);
    const res = { redirect: jest.fn() } as unknown as Response;
    await svc().handleCallback("code", "state", res);
    expect(ai.sealCalendarToken).toHaveBeenCalledWith("rt");
    expect(connections.createGoogle).toHaveBeenCalledWith("u1", "sealed");
  });
});

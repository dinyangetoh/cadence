import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Response } from "express";
import request from "supertest";

import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { jwtGuardThatSetsUser, mockUser } from "../test/mock-jwt-guard";
import { CalendarController } from "./CalendarController";
import { GoogleCalendarOAuthService } from "./GoogleCalendarOAuthService";

describe("CalendarController", () => {
  let app: INestApplication;
  const googleOauth = {
    buildAuthorizeUrl: jest.fn(),
    handleCallback: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const ref = await Test.createTestingModule({
      controllers: [CalendarController],
      providers: [{ provide: GoogleCalendarOAuthService, useValue: googleOauth }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(jwtGuardThatSetsUser(mockUser()))
      .compile();
    app = ref.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it("POST /calendar/google/start", async () => {
    googleOauth.buildAuthorizeUrl.mockResolvedValue({ url: "https://google/oauth" });
    await request(app.getHttpServer())
      .post("/calendar/google/start")
      .expect(201)
      .expect({ url: "https://google/oauth" });
    expect(googleOauth.buildAuthorizeUrl).toHaveBeenCalledWith(mockUser().id);
  });

  it("GET /calendar/google/callback", async () => {
    googleOauth.handleCallback.mockImplementation(async (_c, _s, res: Response) => {
      res.status(200).json({ ok: true });
    });
    await request(app.getHttpServer())
      .get("/calendar/google/callback")
      .query({ code: "c", state: "s" })
      .expect(200)
      .expect({ ok: true });
  });
});

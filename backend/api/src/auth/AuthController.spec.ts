import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";

import { AuthController } from "./AuthController";
import { AuthService } from "./AuthService";
import { COOKIE_REFRESH } from "./auth.constants";
import { CookieAuthService } from "./CookieAuthService";

describe("AuthController", () => {
  let app: INestApplication;
  const auth = {
    signup: jest.fn(),
    login: jest.fn(),
    refresh: jest.fn(),
  };
  const cookies = {
    setAuthCookies: jest.fn(),
    clearAuthCookies: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: CookieAuthService, useValue: cookies },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it("POST /auth/signup sets cookies and returns body", async () => {
    auth.signup.mockResolvedValue({
      access_token: "a",
      refresh_token: "r",
      token_type: "bearer",
    });
    await request(app.getHttpServer())
      .post("/auth/signup")
      .send({ email: "new@example.com", password: "longpassword1" })
      .expect(201)
      .expect({ access_token: "a", refresh_token: "r", token_type: "bearer" });
    expect(cookies.setAuthCookies).toHaveBeenCalled();
  });

  it("POST /auth/login", async () => {
    auth.login.mockResolvedValue({
      access_token: "a",
      refresh_token: "r",
      token_type: "bearer",
    });
    await request(app.getHttpServer())
      .post("/auth/login")
      .send({ username: "u@e.com", password: "longpassword1" })
      .expect(201);
    expect(auth.login).toHaveBeenCalledWith("u@e.com", "longpassword1");
  });

  it("POST /auth/refresh uses cookie when body empty", async () => {
    auth.refresh.mockResolvedValue({
      access_token: "a2",
      refresh_token: "r2",
      token_type: "bearer",
    });
    await request(app.getHttpServer())
      .post("/auth/refresh")
      .set("Cookie", [`${COOKIE_REFRESH}=cookie-rt`])
      .send({})
      .expect(201);
    expect(auth.refresh).toHaveBeenCalledWith("cookie-rt");
  });

  it("POST /auth/logout clears cookies", async () => {
    await request(app.getHttpServer()).post("/auth/logout").expect(201).expect({ ok: true });
    expect(cookies.clearAuthCookies).toHaveBeenCalled();
  });
});

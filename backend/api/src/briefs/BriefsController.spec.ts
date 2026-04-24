import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { jwtGuardThatSetsUser, mockUser } from "../test/mock-jwt-guard";
import { BriefsController } from "./BriefsController";
import { BriefsService } from "./BriefsService";

describe("BriefsController", () => {
  let app: INestApplication;
  const briefs = { today: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const ref = await Test.createTestingModule({
      controllers: [BriefsController],
      providers: [{ provide: BriefsService, useValue: briefs }],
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

  it("GET /briefs/today", async () => {
    briefs.today.mockResolvedValue({ has_brief: false, day: null, body: null });
    await request(app.getHttpServer()).get("/briefs/today").expect(200);
    expect(briefs.today).toHaveBeenCalledWith(mockUser().id);
  });
});

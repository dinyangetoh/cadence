import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { jwtGuardThatSetsUser, mockUser } from "../test/mock-jwt-guard";
import { SettingsController } from "./SettingsController";
import { SettingsService } from "./SettingsService";

describe("SettingsController", () => {
  let app: INestApplication;
  const settings = { getModels: jest.fn(), patchModels: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const ref = await Test.createTestingModule({
      controllers: [SettingsController],
      providers: [{ provide: SettingsService, useValue: settings }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(jwtGuardThatSetsUser(mockUser()))
      .compile();
    app = ref.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it("GET /settings/models", async () => {
    settings.getModels.mockResolvedValue({ model_overrides: { x: 1 } });
    await request(app.getHttpServer())
      .get("/settings/models")
      .expect(200)
      .expect({ model_overrides: { x: 1 } });
    expect(settings.getModels).toHaveBeenCalledWith(mockUser().id);
  });

  it("PATCH /settings/models", async () => {
    settings.patchModels.mockResolvedValue({ model_overrides: {} });
    await request(app.getHttpServer())
      .patch("/settings/models")
      .send({ model_overrides: { a: "b" } })
      .expect(200);
  });
});

import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { HealthController } from "./HealthController";

describe("HealthController", () => {
  let app: INestApplication;

  beforeEach(async () => {
    const ref = await Test.createTestingModule({ controllers: [HealthController] }).compile();
    app = ref.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it("GET /health", async () => {
    await request(app.getHttpServer())
      .get("/health")
      .expect(200)
      .expect({ status: "ok", service: "cadence-api" });
  });
});

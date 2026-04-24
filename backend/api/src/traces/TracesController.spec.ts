import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { jwtGuardThatSetsUser, mockUser } from "../test/mock-jwt-guard";
import { TracesController } from "./TracesController";
import { TracesService } from "./TracesService";

describe("TracesController", () => {
  let app: INestApplication;
  const traces = { list: jest.fn(), getById: jest.fn() };
  const traceId = "550e8400-e29b-41d4-a716-446655440000";

  beforeEach(async () => {
    jest.clearAllMocks();
    const ref = await Test.createTestingModule({
      controllers: [TracesController],
      providers: [{ provide: TracesService, useValue: traces }],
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

  it("GET /traces", async () => {
    traces.list.mockResolvedValue([]);
    await request(app.getHttpServer()).get("/traces").expect(200);
    expect(traces.list).toHaveBeenCalledWith(mockUser().id);
  });

  it("GET /traces/:id", async () => {
    traces.getById.mockResolvedValue({ id: traceId });
    await request(app.getHttpServer()).get(`/traces/${traceId}`).expect(200);
  });

  it("GET /traces/:id rejects invalid uuid", async () => {
    await request(app.getHttpServer()).get("/traces/not-a-uuid").expect(400);
  });
});

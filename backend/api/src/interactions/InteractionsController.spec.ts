import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { jwtGuardThatSetsUser, mockUser } from "../test/mock-jwt-guard";
import { InteractionsController } from "./InteractionsController";
import { InteractionService } from "./InteractionService";

describe("InteractionsController", () => {
  let app: INestApplication;
  const interactions = { list: jest.fn(), create: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const ref = await Test.createTestingModule({
      controllers: [InteractionsController],
      providers: [{ provide: InteractionService, useValue: interactions }],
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

  it("GET /interactions", async () => {
    interactions.list.mockResolvedValue([]);
    await request(app.getHttpServer()).get("/interactions").expect(200);
    expect(interactions.list).toHaveBeenCalledWith(mockUser().id, undefined);
  });

  it("GET /interactions?person_id=", async () => {
    interactions.list.mockResolvedValue([]);
    await request(app.getHttpServer()).get("/interactions").query({ person_id: "p1" }).expect(200);
    expect(interactions.list).toHaveBeenCalledWith(mockUser().id, "p1");
  });

  it("POST /interactions", async () => {
    interactions.create.mockResolvedValue({ id: "i1" });
    await request(app.getHttpServer())
      .post("/interactions")
      .send({
        person_id: "550e8400-e29b-41d4-a716-446655440001",
        summary: "met",
      })
      .expect(201);
  });
});

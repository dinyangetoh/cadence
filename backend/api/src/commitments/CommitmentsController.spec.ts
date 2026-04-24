import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { jwtGuardThatSetsUser, mockUser } from "../test/mock-jwt-guard";
import { CommitmentsController } from "./CommitmentsController";
import { CommitmentsService } from "./CommitmentsService";

describe("CommitmentsController", () => {
  let app: INestApplication;
  const commitments = { list: jest.fn(), create: jest.fn(), patch: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const ref = await Test.createTestingModule({
      controllers: [CommitmentsController],
      providers: [{ provide: CommitmentsService, useValue: commitments }],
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

  it("GET /commitments", async () => {
    commitments.list.mockResolvedValue([]);
    await request(app.getHttpServer()).get("/commitments").expect(200);
    expect(commitments.list).toHaveBeenCalledWith(mockUser().id, undefined);
  });

  it("POST /commitments", async () => {
    commitments.create.mockResolvedValue({ id: "c1" });
    await request(app.getHttpServer()).post("/commitments").send({ title: "Do thing" }).expect(201);
  });

  it("PATCH /commitments/:id", async () => {
    commitments.patch.mockResolvedValue({ id: "c1", status: "done" });
    await request(app.getHttpServer()).patch("/commitments/c1").send({ status: "done" }).expect(200);
  });
});

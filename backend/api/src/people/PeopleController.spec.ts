import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { InteractionService } from "../interactions/InteractionService";
import { jwtGuardThatSetsUser, mockUser } from "../test/mock-jwt-guard";
import { PeopleController } from "./PeopleController";
import { PeopleService } from "./PeopleService";

describe("PeopleController", () => {
  let app: INestApplication;
  const people = { list: jest.fn(), create: jest.fn(), patch: jest.fn() };
  const interactions = { listForPerson: jest.fn(), createForPerson: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const ref = await Test.createTestingModule({
      controllers: [PeopleController],
      providers: [
        { provide: PeopleService, useValue: people },
        { provide: InteractionService, useValue: interactions },
      ],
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

  it("GET /people", async () => {
    people.list.mockResolvedValue([]);
    await request(app.getHttpServer()).get("/people").expect(200).expect([]);
  });

  it("POST /people", async () => {
    people.create.mockResolvedValue({ id: "p1" });
    await request(app.getHttpServer())
      .post("/people")
      .send({ name: "Ada", relationship_type: "client" })
      .expect(201);
  });

  it("PATCH /people/:personId", async () => {
    people.patch.mockResolvedValue({ id: "p1", name: "Bob" });
    await request(app.getHttpServer()).patch("/people/p1").send({ name: "Bob" }).expect(200);
  });

  it("GET /people/:personId/interactions", async () => {
    interactions.listForPerson.mockResolvedValue([]);
    await request(app.getHttpServer()).get("/people/p1/interactions").expect(200).expect([]);
  });

  it("POST /people/:personId/interactions", async () => {
    interactions.createForPerson.mockResolvedValue({ id: "i1" });
    await request(app.getHttpServer())
      .post("/people/p1/interactions")
      .send({ summary: "note" })
      .expect(201);
  });
});

import { BadRequestException, INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { jwtGuardThatSetsUser, mockUser } from "../test/mock-jwt-guard";
import { ChatController } from "./ChatController";
import { ChatPendingCommitmentService } from "./ChatPendingCommitmentService";
import { ChatRunService } from "./ChatRunService";
import { ChatSseProxyService } from "./ChatSseProxyService";
import { ChatThreadService } from "./ChatThreadService";

describe("ChatController", () => {
  let app: INestApplication;
  const threads = { listThreads: jest.fn(), createThread: jest.fn(), listMessages: jest.fn() };
  const runs = { postMessage: jest.fn(), resumeHitl: jest.fn() };
  const pendingCommitments = { confirm: jest.fn() };
  const sseProxy = { proxyInternalStream: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const ref = await Test.createTestingModule({
      controllers: [ChatController],
      providers: [
        { provide: ChatThreadService, useValue: threads },
        { provide: ChatRunService, useValue: runs },
        { provide: ChatPendingCommitmentService, useValue: pendingCommitments },
        { provide: ChatSseProxyService, useValue: sseProxy },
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

  const threadId = "550e8400-e29b-41d4-a716-446655440000";

  it("GET /chat/threads", async () => {
    threads.listThreads.mockResolvedValue([]);
    await request(app.getHttpServer()).get("/chat/threads").expect(200);
  });

  it("POST /chat/threads", async () => {
    threads.createThread.mockResolvedValue({ thread_id: "t1" });
    await request(app.getHttpServer()).post("/chat/threads").send({ title: "Hi" }).expect(201);
  });

  it("POST /chat/threads without title", async () => {
    threads.createThread.mockResolvedValue({ thread_id: "t2" });
    await request(app.getHttpServer()).post("/chat/threads").send({}).expect(201);
    expect(threads.createThread).toHaveBeenCalledWith(mockUser().id, null);
  });

  it("GET /chat/threads/:id/messages", async () => {
    threads.listMessages.mockResolvedValue([]);
    await request(app.getHttpServer()).get(`/chat/threads/${threadId}/messages`).expect(200);
  });

  it("POST /chat/messages", async () => {
    runs.postMessage.mockResolvedValue({ message_id: "m1", run_id: "r1", stream_url: "/s" });
    await request(app.getHttpServer())
      .post("/chat/messages")
      .send({ thread_id: threadId, text: "hello" })
      .expect(201);
  });

  it("POST /chat/resume", async () => {
    runs.resumeHitl.mockResolvedValue({ run_id: "r2", stream_url: "/s" });
    await request(app.getHttpServer())
      .post("/chat/resume")
      .send({ thread_id: threadId, resume: true })
      .expect(201);
  });

  it("POST /chat/commitments/confirm", async () => {
    pendingCommitments.confirm.mockResolvedValue({ ok: true });
    await request(app.getHttpServer())
      .post("/chat/commitments/confirm")
      .send({ token: "tok", accept: true })
      .expect(201);
  });

  it("GET /chat/stream without run_id returns 400", async () => {
    sseProxy.proxyInternalStream.mockImplementation(() => {
      throw new BadRequestException("run_id required");
    });
    await request(app.getHttpServer()).get("/chat/stream").expect(400);
  });
});

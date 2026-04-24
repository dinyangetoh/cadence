import { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import type { Response } from "express";
import httpProxy from "http-proxy";
import request from "supertest";

import { TelegramController } from "./TelegramController";

describe("TelegramController", () => {
  let app: INestApplication;
  const mockWeb = jest.fn();

  beforeAll(() => {
    jest.spyOn(httpProxy, "createProxyServer").mockImplementation(
      () =>
        ({
          on: jest.fn(),
          web: mockWeb,
        }) as unknown as ReturnType<typeof httpProxy.createProxyServer>,
    );
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    mockWeb.mockImplementation((_req: unknown, res: Response) => {
      res.status(204).end();
    });
    const ref = await Test.createTestingModule({
      controllers: [TelegramController],
      providers: [
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: () => "http://ai-backend.test",
            get: (k: string) => (k === "internalApiSecret" ? "secret" : ""),
          },
        },
      ],
    }).compile();
    app = ref.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it("POST /telegram/webhook proxies with rewritten path and sets secret on proxyReq", async () => {
    await request(app.getHttpServer()).post("/telegram/webhook?q=1").expect(204);
    expect(mockWeb).toHaveBeenCalled();
    const [, , opts] = mockWeb.mock.calls[0];
    expect(opts).toMatchObject({ target: "http://ai-backend.test", changeOrigin: true });
    const createMock = httpProxy.createProxyServer as jest.Mock;
    const instance = createMock.mock.results[createMock.mock.results.length - 1]?.value as {
      on: jest.Mock;
    };
    const proxyReqCb = instance.on.mock.calls.find((c: string[]) => c[0] === "proxyReq")?.[1] as (
      req: { setHeader: (k: string, v: string) => void },
    ) => void;
    const proxyReq = { setHeader: jest.fn() };
    proxyReqCb(proxyReq);
    expect(proxyReq.setHeader).toHaveBeenCalledWith("x-internal-secret", "secret");

    const refNoSecret = await Test.createTestingModule({
      controllers: [TelegramController],
      providers: [
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: () => "http://ai-backend.test",
            get: () => "",
          },
        },
      ],
    }).compile();
    const appNoSecret = refNoSecret.createNestApplication();
    await appNoSecret.init();
    const createNoSecret = httpProxy.createProxyServer as jest.Mock;
    const instNoSecret = createNoSecret.mock.results[createNoSecret.mock.results.length - 1]
      .value as { on: jest.Mock };
    const proxyReqCbNoSecret = instNoSecret.on.mock.calls.find((c: string[]) => c[0] === "proxyReq")?.[1] as (
      req: { setHeader: jest.Mock },
    ) => void;
    const pr2 = { setHeader: jest.fn() };
    proxyReqCbNoSecret(pr2);
    expect(pr2.setHeader).not.toHaveBeenCalled();
    await appNoSecret.close();

    const errCb = instance.on.mock.calls.find((c: string[]) => c[0] === "error")?.[1] as (
      err: Error,
      _req: unknown,
      res: { headersSent: boolean; statusCode: number; setHeader: jest.Mock; end: jest.Mock },
    ) => void;
    const errRes = {
      headersSent: false,
      statusCode: 0,
      setHeader: jest.fn(),
      end: jest.fn(),
    };
    errCb(new Error("upstream"), {}, errRes);
    expect(errRes.statusCode).toBe(502);
    expect(errRes.end).toHaveBeenCalled();
  });
});

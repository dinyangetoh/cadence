import { BadRequestException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";

import { ChatSseProxyService } from "./ChatSseProxyService";

describe("ChatSseProxyService", () => {
  const config = {
    getOrThrow: jest.fn().mockReturnValue("http://backend.test"),
    get: jest.fn().mockReturnValue(""),
  } as unknown as ConfigService;

  it("throws when run_id missing", () => {
    const svc = new ChatSseProxyService(config);
    expect(() => svc.proxyInternalStream("  ", {} as Request, {} as Response)).toThrow(
      BadRequestException,
    );
  });
});

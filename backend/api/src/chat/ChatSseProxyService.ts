import { BadRequestException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";
import * as http from "http";
import * as https from "https";
import { URL } from "url";

@Injectable()
export class ChatSseProxyService {
  constructor(private readonly config: ConfigService) {}

  proxyInternalStream(runId: string | undefined, req: Request, res: Response): void {
    if (!runId?.trim()) throw new BadRequestException("run_id required");
    const backend = this.config.getOrThrow<string>("backendOrigin");
    const secret = this.config.get<string>("internalApiSecret") ?? "";
    const u = new URL("/internal/stream", backend);
    u.searchParams.set("run_id", runId);
    const headers: Record<string, string> = {};
    if (secret) headers["x-internal-secret"] = secret;
    const lid = req.headers["last-event-id"] ?? req.headers["Last-Event-ID"];
    if (lid) headers["Last-Event-ID"] = String(lid);
    const lib = u.protocol === "https:" ? https : http;
    const upstream = lib.request(
      u,
      { method: "GET", headers },
      (up) => {
        res.status(up.statusCode ?? 502);
        const hop = ["content-type", "cache-control", "connection", "x-accel-buffering"];
        for (const h of hop) {
          const v = up.headers[h];
          if (v) res.setHeader(h, v);
        }
        up.pipe(res);
        up.on("error", () => {
          if (!res.headersSent) res.status(502).end();
        });
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) res.status(502).end();
    });
    upstream.end();
  }
}

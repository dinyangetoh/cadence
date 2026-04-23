import { All, Controller, Req, Res } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";
import httpProxy from "http-proxy";
import type { ClientRequest, IncomingMessage, ServerResponse } from "http";
import type { Socket } from "net";

@Controller("telegram")
export class TelegramController {
  private readonly proxy = httpProxy.createProxyServer({
    xfwd: true,
    proxyTimeout: 0,
    timeout: 0,
  });

  constructor(private readonly config: ConfigService) {
    this.proxy.on("proxyReq", (proxyReq: ClientRequest) => {
      const secret = (this.config.get<string>("internalApiSecret") ?? "").trim();
      if (secret) proxyReq.setHeader("x-internal-secret", secret);
    });
    this.proxy.on("error", (err: Error, _req: IncomingMessage, res: ServerResponse | Socket) => {
      if ("headersSent" in res && !res.headersSent) {
        res.statusCode = 502;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ detail: "Upstream error", message: String(err?.message ?? err) }));
      }
    });
  }

  @All("webhook")
  webhook(@Req() req: Request, @Res() res: Response): void {
    const target = this.config.getOrThrow<string>("backendOrigin");
    const q = req.url?.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    req.url = `/internal/telegram/webhook${q}`;
    this.proxy.web(req, res, { target, changeOrigin: true });
  }
}

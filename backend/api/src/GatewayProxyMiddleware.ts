import { Injectable, NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import * as httpProxy from "http-proxy";

@Injectable()
export class GatewayProxyMiddleware implements NestMiddleware {
  private readonly proxy = httpProxy.createProxyServer({
    xfwd: true,
    proxyTimeout: 0,
    timeout: 0,
  });

  constructor() {
    this.proxy.on("error", (err, _req, res) => {
      const r = res as Response;
      if (!r.headersSent) {
        r.status(502).json({ detail: "Upstream error", message: String(err?.message ?? err) });
      }
    });
  }

  use(req: Request, res: Response, _next: NextFunction) {
    if (req.path === "/health" || req.path === "") {
      res.status(200).json({ status: "ok", service: "cadence-api" });
      return;
    }
    const target = (process.env.BACKEND_ORIGIN ?? "http://127.0.0.1:8000").replace(/\/$/, "");
    const secret = process.env.INTERNAL_API_SECRET ?? "";
    if (secret) req.headers["x-internal-secret"] = secret;
    this.proxy.web(req, res, { target, changeOrigin: true });
  }
}

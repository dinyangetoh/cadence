import { HttpService } from "@nestjs/axios";
import { ConfigService } from "@nestjs/config";
import { of, throwError } from "rxjs";

import { AiBackendService } from "./AiBackendService";

describe("AiBackendService", () => {
  const http = { post: jest.fn() };
  const config = {
    get: jest.fn(),
    getOrThrow: jest.fn((k: string) => {
      if (k === "backendOrigin") return "http://ai.test";
      throw new Error(k);
    }),
  } as unknown as ConfigService;

  beforeEach(() => {
    jest.clearAllMocks();
    config.get = jest.fn().mockReturnValue("");
  });

  it("invoke posts with optional secret header", async () => {
    (config.get as jest.Mock).mockReturnValue("secret");
    http.post.mockReturnValue(of({ data: { run_id: "r1" } }));
    const svc = new AiBackendService(http as unknown as HttpService, config);
    const out = await svc.invoke({
      user_id: "u1",
      thread_id: "t1",
      text: "hi",
      channel: "web",
      run_id: "run1",
    });
    expect(out.run_id).toBe("r1");
    expect(http.post).toHaveBeenCalledWith(
      "http://ai.test/internal/invoke",
      expect.any(Object),
      expect.objectContaining({
        headers: { "x-internal-secret": "secret" },
      }),
    );
  });

  it("resume posts to internal resume", async () => {
    http.post.mockReturnValue(of({ data: { run_id: "r2" } }));
    const svc = new AiBackendService(http as unknown as HttpService, config);
    await svc.resume({
      user_id: "u1",
      thread_id: "t1",
      channel: "web",
      run_id: "run1",
      resume: { a: 1 },
    });
    expect(http.post).toHaveBeenCalledWith(
      "http://ai.test/internal/resume",
      expect.any(Object),
      expect.objectContaining({ headers: {} }),
    );
  });

  it("sealCalendarToken returns sealed", async () => {
    http.post.mockReturnValue(of({ data: { sealed: "enc" } }));
    const svc = new AiBackendService(http as unknown as HttpService, config);
    const sealed = await svc.sealCalendarToken("plain");
    expect(sealed).toBe("enc");
    expect(http.post).toHaveBeenCalledWith(
      "http://ai.test/internal/crypto/seal-calendar-token",
      { plaintext: "plain" },
      expect.any(Object),
    );
  });

  it("propagates http errors", async () => {
    http.post.mockReturnValue(throwError(() => new Error("network")));
    const svc = new AiBackendService(http as unknown as HttpService, config);
    await expect(svc.invoke({ user_id: "u", thread_id: "t", text: "x", channel: "web", run_id: "r" })).rejects.toThrow(
      "network",
    );
  });
});

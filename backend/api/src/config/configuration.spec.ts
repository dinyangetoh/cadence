describe("configuration", () => {
  const OLD = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...OLD };
  });

  afterAll(() => {
    process.env = OLD;
  });

  it("uses CORS_ORIGINS only in production", async () => {
    process.env.NODE_ENV = "production";
    process.env.CORS_ORIGINS = "https://app.example.com,https://admin.example.com";
    const configuration = (await import("./configuration")).default;
    expect(configuration().corsOrigins).toEqual([
      "https://app.example.com",
      "https://admin.example.com",
    ]);
  });

  it("merges dev defaults when not production", async () => {
    process.env.NODE_ENV = "development";
    process.env.CORS_ORIGINS = "https://custom.dev";
    const configuration = (await import("./configuration")).default;
    const origins = configuration().corsOrigins;
    expect(origins).toContain("https://custom.dev");
    expect(origins).toContain("http://localhost:3000");
  });

  it("exposes jwt and redis defaults", async () => {
    delete process.env.JWT_SECRET;
    delete process.env.REDIS_URL;
    delete process.env.VALKEY_URL;
    const configuration = (await import("./configuration")).default;
    const c = configuration();
    expect(c.jwtSecret).toContain("dev-jwt-secret");
    expect(c.redisUrl).toBe("redis://localhost:6379/0");
  });
});

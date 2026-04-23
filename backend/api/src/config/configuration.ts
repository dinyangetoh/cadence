export default () => ({
  port: parseInt(process.env.PORT ?? "3001", 10),
  jwtSecret: process.env.JWT_SECRET ?? "dev-jwt-secret-change-in-production-min-32-chars!!",
  jwtIssuer: process.env.JWT_ISSUER ?? "cadence",
  accessTokenExpireMinutes: parseInt(process.env.ACCESS_TOKEN_EXPIRE_MINUTES ?? "15", 10),
  refreshTokenExpireDays: parseInt(process.env.REFRESH_TOKEN_EXPIRE_DAYS ?? "7", 10),
  redisUrl: process.env.REDIS_URL ?? process.env.VALKEY_URL ?? "redis://localhost:6379/0",
  corsOrigins: (process.env.CORS_ORIGINS ?? "http://localhost:3000")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  authCookieSecure: process.env.AUTH_COOKIE_SECURE === "true",
  authCookieSameSite: (process.env.AUTH_COOKIE_SAMESITE ?? "lax").toLowerCase(),
  backendOrigin: (process.env.BACKEND_ORIGIN ?? "http://127.0.0.1:8000").replace(/\/$/, ""),
  internalApiSecret: (process.env.INTERNAL_API_SECRET ?? "").trim(),
  googleOauthClientId: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
  googleOauthClientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
  googleOauthRedirectUri:
    process.env.GOOGLE_OAUTH_REDIRECT_URI ?? "http://localhost:3001/calendar/google/callback",
  calendarOauthSuccessRedirect:
    process.env.CALENDAR_OAUTH_SUCCESS_REDIRECT ?? "http://localhost:3000/commitments?calendar=connected",
  calendarFernetKey: (process.env.CALENDAR_FERNET_KEY ?? "").trim(),
  telegramWebhookSecret: (process.env.TELEGRAM_WEBHOOK_SECRET ?? "").trim(),
});

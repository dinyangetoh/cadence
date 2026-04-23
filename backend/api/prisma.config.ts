import "dotenv/config";
import { defineConfig } from "prisma/config";

// `prisma generate` does not connect; a fallback allows builds without a local `.env`.
// Use a real `DATABASE_URL` for migrate/db pull/studio and for Nest at runtime.
const url =
  process.env.DATABASE_URL ??
  "postgresql://127.0.0.1:5432/postgres?schema=public";

export default defineConfig({
  schema: "./prisma/schema.prisma",
  datasource: { url },
});

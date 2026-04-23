/**
 * Narrow contracts for Nest BFF responses where FastAPI-generated `api-types.ts` may drift.
 * Prefer `npm run codegen:from-nest-bff` in apps/web once `backend/api/openapi.json` exists.
 */
import type { components } from "@/lib/api-types";

/** Mirrors Nest `GET /people/:personId/interactions` rows (same shape as InteractionOut when aligned). */
export type NestPersonInteractionRow = components["schemas"]["InteractionOut"];

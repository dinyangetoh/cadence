export function apiBase(): string {
  return (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/$/, "");
}

/** When true, Inbox and People use local mock data instead of the API (design reviews / offline demos). */
export function isDemoMode(): boolean {
  const v = process.env.NEXT_PUBLIC_DEMO_MODE;
  return v === "1" || v === "true";
}

/** Server Components / Route Handlers — prefer `API_URL` so preview/prod need not bake secrets into the client bundle. */
export function serverApiBase(): string {
  return (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/$/, "");
}

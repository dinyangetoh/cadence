export function apiBase(): string {
  return (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/$/, "");
}

/** Server Components / Route Handlers — prefer `API_URL` so preview/prod need not bake secrets into the client bundle. */
export function serverApiBase(): string {
  return (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/$/, "");
}

import { apiBase } from "@/lib/clientConfig";

export async function clearSession(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    await fetch(`${apiBase()}/auth/logout`, { method: "POST", credentials: "include" });
  } catch {
    /* ignore */
  }
}

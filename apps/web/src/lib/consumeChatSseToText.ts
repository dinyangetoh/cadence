import { getSession } from "next-auth/react";

import type { TraceFinalPayload } from "@/components/modules/inbox/traceTypes";
import { parseSseBlock } from "@/lib/parseSseBlock";

export type ConsumeChatSseOptions = {
  signal?: AbortSignal;
  onAssistantDelta?: (delta: string) => void;
};

/**
 * Reads an authenticated chat SSE stream until `final` or `done`, returns assistant text from `final.response`.
 */
export async function consumeChatSseToText(streamUrl: string, options?: ConsumeChatSseOptions): Promise<string> {
  const session = await getSession();
  const token = session?.accessToken;
  if (!token) throw new Error("Not signed in");

  const res = await fetch(streamUrl, {
    method: "GET",
    credentials: "include",
    signal: options?.signal,
    headers: {
      Accept: "text/event-stream",
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok || !res.body) {
    throw new Error(`Stream failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let carry = "";
  let fromFinal: string | null = null;
  const deltas: string[] = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    carry += decoder.decode(value, { stream: true });

    let sep: number;
    while ((sep = carry.indexOf("\n\n")) !== -1) {
      const raw = carry.slice(0, sep);
      carry = carry.slice(sep + 2);
      const parsed = parseSseBlock(raw);
      if (!parsed) continue;
      let payload: unknown = parsed.data;
      try {
        payload = JSON.parse(parsed.data) as unknown;
      } catch {
        /* keep string */
      }
      if (parsed.event === "assistant_delta" && payload && typeof payload === "object" && "delta" in payload) {
        const d = String((payload as { delta?: unknown }).delta ?? "");
        if (d) {
          deltas.push(d);
          options?.onAssistantDelta?.(d);
        }
      }
      if (parsed.event === "final") {
        const p = payload as TraceFinalPayload;
        if (p?.error) throw new Error(String(p.error));
        if (typeof p?.response === "string" && p.response.trim()) {
          fromFinal = p.response;
        }
      }
    }
  }

  if (fromFinal != null) return fromFinal;
  const joined = deltas.join("");
  if (joined.trim()) return joined;
  throw new Error("No assistant response in stream");
}

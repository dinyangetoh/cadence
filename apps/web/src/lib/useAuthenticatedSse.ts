import { getSession } from "next-auth/react";
import { useEffect, useRef } from "react";

import type { SseHandlerMap } from "@/lib/useEventStream";

function parseSseBlock(block: string): { id: string; event: string; data: string } | null {
  const lines = block.split(/\r?\n/).filter((l) => l.length > 0);
  let id = "";
  let event = "message";
  const dataParts: string[] = [];
  for (const line of lines) {
    if (line.startsWith("id:")) {
      id = line.slice(3).trim();
    } else if (line.startsWith("event:")) {
      event = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataParts.push(line.startsWith("data: ") ? line.slice(6) : line.slice(5));
    }
  }
  if (!dataParts.length) return null;
  return { id, event, data: dataParts.join("\n") };
}

/**
 * SSE over fetch with Bearer auth (EventSource cannot send Authorization).
 */
export function useAuthenticatedSse(
  url: string | null,
  handlers: SseHandlerMap,
  enabled: boolean,
  onTransportError?: () => void,
) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const onErrorRef = useRef(onTransportError);
  onErrorRef.current = onTransportError;

  useEffect(() => {
    if (!url || !enabled) return;

    const ac = new AbortController();
    let cancelled = false;

    void (async () => {
      try {
        const session = await getSession();
        const token = session?.accessToken;
        if (!token || cancelled) {
          onErrorRef.current?.();
          return;
        }

        const res = await fetch(url, {
          method: "GET",
          credentials: "include",
          signal: ac.signal,
          headers: {
            Accept: "text/event-stream",
            Authorization: `Bearer ${token}`,
          },
        });

        if (!res.ok || !res.body || cancelled) {
          onErrorRef.current?.();
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let carry = "";

        while (!cancelled) {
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
            const fn = handlersRef.current[parsed.event];
            if (fn) fn(payload, parsed.id);
          }
        }
      } catch {
        if (ac.signal.aborted || cancelled) return;
        onErrorRef.current?.();
      }
    })();

    return () => {
      cancelled = true;
      ac.abort();
    };
  }, [url, enabled]);
}

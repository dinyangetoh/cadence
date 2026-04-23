import { useEffect, useRef } from "react";

export type SseHandlerMap = {
  [event: string]: (data: unknown, lastEventId: string) => void;
};

/**
 * Subscribes to an SSE URL. Browsers resend Last-Event-ID on reconnect when the server emits `id:` fields.
 */
export function useEventStream(url: string | null, handlers: SseHandlerMap, enabled: boolean) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!url || !enabled) return;
    const es = new EventSource(url, { withCredentials: true });
    const makeListener =
      (eventType: string) =>
      (ev: Event): void => {
        const me = ev as MessageEvent;
        let payload: unknown = me.data;
        try {
          payload = JSON.parse(String(me.data));
        } catch {
          /* keep string */
        }
        const lid = typeof me.lastEventId === "string" ? me.lastEventId : "";
        handlersRef.current[eventType]?.(payload, lid);
      };
    for (const eventType of Object.keys(handlersRef.current)) {
      es.addEventListener(eventType, makeListener(eventType));
    }
    return () => {
      es.close();
    };
  }, [url, enabled]);
}

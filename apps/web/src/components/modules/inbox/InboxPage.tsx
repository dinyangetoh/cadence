"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { TracePanel, type TimelineEntry, type TraceFinalPayload } from "@/components/modules/inbox/TracePanel";
import { apiBase } from "@/lib/clientConfig";
import { useEventStream } from "@/lib/useEventStream";
import {
  useListThreadsQuery,
  useCreateThreadMutation,
  useListMessagesQuery,
  usePostMessageMutation,
  useConfirmPendingCommitMutation,
} from "@/store/api/cadenceApi";

function createThreadErrorMessage(err: unknown): string {
  if (typeof err === "object" && err !== null && "data" in err) {
    const data = (err as { data: unknown }).data;
    if (typeof data === "object" && data !== null && "detail" in data) {
      const d = (data as { detail: unknown }).detail;
      if (typeof d === "string") return d;
      if (Array.isArray(d)) {
        const parts = d
          .map((x) => (typeof x === "object" && x !== null && "msg" in x ? String((x as { msg: unknown }).msg) : null))
          .filter(Boolean);
        if (parts.length) return parts.join("; ");
      }
    }
  }
  if (typeof err === "object" && err !== null && "status" in err) {
    const s = (err as { status: unknown }).status;
    if (typeof s === "number") return `Could not create thread (HTTP ${s}).`;
  }
  return "Could not create thread.";
}

export function InboxPage() {
  const [threadId, setThreadId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [finalPayload, setFinalPayload] = useState<TraceFinalPayload | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const threadIdRef = useRef<string | null>(null);

  const {
    data: threads = [],
    isLoading: threadsLoading,
    isError: threadsError,
    error: threadsErr,
    isSuccess: threadsOk,
  } = useListThreadsQuery();
  const unauthorized =
    threadsError &&
    typeof threadsErr === "object" &&
    threadsErr !== null &&
    "status" in threadsErr &&
    (threadsErr as { status: number }).status === 401;
  const authed = threadsOk;

  useEffect(() => {
    threadIdRef.current = threadId;
  }, [threadId]);
  const [createThread, { isLoading: creatingThread }] = useCreateThreadMutation();
  const [createThreadError, setCreateThreadError] = useState<string | null>(null);
  const {
    data: messages = [],
    refetch: refetchMessages,
  } = useListMessagesQuery(threadId!, {
    skip: !authed || !threadId,
  });
  const [postMessage] = usePostMessageMutation();
  const [confirmPendingCommit] = useConfirmPendingCommitMutation();

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const streamHandlers = useMemo(
    () => ({
      node_end: (data: unknown) => {
        const d = data as { node?: string; at?: string };
        if (d?.node) {
          setTimeline((t) => [...t, { node: d.node as string, at: d.at ?? "" }]);
        }
      },
      final: (data: unknown) => {
        setFinalPayload(data as TraceFinalPayload);
      },
      done: () => {
        setStreamUrl(null);
        const tid = threadIdRef.current;
        if (tid) void refetchMessages();
      },
    }),
    [refetchMessages]
  );

  useEventStream(streamUrl, streamHandlers, !!streamUrl);

  const sending = !!streamUrl;

  async function handleCreateThread() {
    setCreateThreadError(null);
    try {
      const row = await createThread({ title: "Chat" }).unwrap();
      setThreadId(row.thread_id);
      setTimeline([]);
      setFinalPayload(null);
    } catch (e) {
      setCreateThreadError(createThreadErrorMessage(e));
    }
  }

  async function handleSendMessage() {
    if (!threadId || !draft.trim() || sending) return;
    setTimeline([]);
    setFinalPayload(null);
    const acc = await postMessage({ thread_id: threadId, text: draft.trim() }).unwrap();
    setDraft("");
    await refetchMessages();
    setStreamUrl(`${apiBase()}${acc.stream_url}`);
  }

  if (threadsLoading && !threadsError) {
    return (
      <main>
        <h1>Inbox</h1>
        <p className="text-cadence-muted">Loading…</p>
      </main>
    );
  }

  if (!authed || unauthorized) {
    return (
      <main>
        <h1>Inbox</h1>
        <div className="mb-4 rounded-[var(--radius-cadence)] border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
          Log in to use the inbox.
        </div>
        <p>
          <Link href="/login">Log in</Link> · <Link href="/signup">Sign up</Link>
        </p>
      </main>
    );
  }

  return (
    <div className="grid grid-cols-[200px_1fr] items-start gap-6">
      <aside>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="m-0">Threads</h2>
          <button
            type="button"
            disabled={creatingThread}
            onClick={() => void handleCreateThread()}
            className="rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface px-2.5 py-1 text-[0.78rem] font-medium text-cadence-text hover:bg-cadence-bg disabled:cursor-not-allowed disabled:opacity-50"
          >
            {creatingThread ? "…" : "+ New"}
          </button>
        </div>
        {createThreadError ? (
          <div className="mb-2 rounded-[var(--radius-cadence)] border border-red-200 bg-red-50 px-2.5 py-2 text-[0.78rem] text-red-900">
            {createThreadError}
          </div>
        ) : null}
        <ul className="m-2 mt-2 flex list-none flex-col gap-0.5 p-0">
          {threadsLoading && !threads.length ? (
            <li className="px-2.5 py-2 text-[0.82rem] text-cadence-muted">Loading…</li>
          ) : null}
          {!threadsLoading && threads.length === 0 ? (
            <li className="px-2.5 py-2 text-[0.82rem] text-cadence-muted">No threads yet.</li>
          ) : null}
          {threads.map((t) => (
            <li key={t.thread_id} className="p-0">
              <button
                type="button"
                onClick={() => {
                  setThreadId(t.thread_id);
                  setTimeline([]);
                  setFinalPayload(null);
                }}
                className={`w-full cursor-pointer truncate rounded-[var(--radius-cadence)] border-0 bg-transparent px-2.5 py-1.5 text-left text-[0.85rem] transition-colors hover:bg-cadence-bg hover:text-cadence-text ${
                  threadId === t.thread_id ? "bg-blue-50 font-semibold text-cadence-accent" : "text-cadence-muted"
                }`}
              >
                {t.title || t.thread_id.slice(0, 8)}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section>
        <h1 className="mt-0">Inbox</h1>
        {!threadId ? (
          <div className="py-12 text-center text-[0.9rem] text-cadence-muted">
            <p>Select a thread or create a new one to start chatting.</p>
          </div>
        ) : (
          <>
            <div className="mb-3 max-h-[440px] min-h-[280px] overflow-y-auto rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface p-4">
              {messages.length === 0 && (
                <div className="py-6 text-center text-cadence-muted">Send a message to get started.</div>
              )}
              {messages.map((m) => (
                <div key={m.id} className={`mb-3 flex flex-col gap-0.5 ${m.role === "user" ? "items-end" : "items-start"}`}>
                  <span className="px-1 text-[0.72rem] text-cadence-muted">{m.role === "user" ? "You" : "Cadence"}</span>
                  <div
                    className={`max-w-[80%] whitespace-pre-wrap break-words rounded-xl px-3.5 py-2.5 text-[0.9rem] leading-relaxed ${
                      m.role === "user"
                        ? "rounded-br-sm bg-cadence-user-bubble text-white"
                        : "rounded-bl-sm bg-cadence-assistant-bubble text-cadence-assistant-text"
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              ))}
              {sending ? (
                <div className="flex flex-col items-start gap-0.5">
                  <span className="px-1 text-[0.72rem] text-cadence-muted">Cadence</span>
                  <div className="rounded-xl rounded-bl-sm bg-cadence-assistant-bubble px-3.5 py-2.5 text-[0.9rem] text-cadence-muted">
                    Thinking…
                  </div>
                </div>
              ) : null}
              <div ref={chatEndRef} />
            </div>

            <TracePanel timeline={timeline} finalPayload={finalPayload} />

            {finalPayload?.pending_commit ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface px-3.5 py-2.5 text-[0.88rem]">
                <span className="text-cadence-text">
                  Save commitment: <strong>{finalPayload.pending_commit.title}</strong>
                </span>
                <button
                  type="button"
                  className="rounded-[var(--radius-cadence)] border border-cadence-accent bg-cadence-accent px-3 py-1 text-xs font-semibold text-white"
                  onClick={() => {
                    const pc = finalPayload.pending_commit;
                    if (!pc) return;
                    void confirmPendingCommit({ token: pc.token, accept: true })
                      .unwrap()
                      .then(() => {
                        setFinalPayload((fp) => (fp ? { ...fp, pending_commit: undefined } : null));
                        void refetchMessages();
                      });
                  }}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  className="rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-bg px-3 py-1 text-xs font-medium text-cadence-text"
                  onClick={() => {
                    const pc = finalPayload.pending_commit;
                    if (!pc) return;
                    void confirmPendingCommit({ token: pc.token, accept: false })
                      .unwrap()
                      .then(() => {
                        setFinalPayload((fp) => (fp ? { ...fp, pending_commit: undefined } : null));
                      });
                  }}
                >
                  Dismiss
                </button>
              </div>
            ) : null}

            <div className="mt-3 flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Message…"
                disabled={sending}
                className="min-w-0 flex-1 rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface px-3 py-2 text-[0.9rem] outline-none focus:border-cadence-accent focus:shadow-[0_0_0_3px_rgba(37,99,235,0.1)]"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendMessage();
                  }
                }}
              />
              <button
                type="button"
                onClick={() => void handleSendMessage()}
                disabled={sending || !draft.trim()}
                className="inline-flex shrink-0 items-center justify-center rounded-[var(--radius-cadence)] border border-cadence-accent bg-cadence-accent px-4 py-2 text-sm font-medium text-white hover:bg-cadence-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? "…" : "Send"}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

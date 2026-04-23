"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch } from "react-redux";

import { TracePanel, type TimelineEntry, type TraceFinalPayload } from "@/components/modules/inbox/TracePanel";
import { apiBase, isDemoMode } from "@/lib/clientConfig";
import { formatRelativeThreadTime } from "@/lib/formatThreadTime";
import { DEMO_INBOX_REPLY, INBOX_DEMO_THREADS, type DemoInboxMessage, type DemoInboxThread } from "@/lib/inboxMock";
import { useAuthenticatedSse } from "@/lib/useAuthenticatedSse";
import {
  cadenceApi,
  useListThreadsQuery,
  useCreateThreadMutation,
  useListMessagesQuery,
  usePostMessageMutation,
  useResumeAgentMutation,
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

function nowClock(): string {
  return new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
}

const SUGGESTIONS = [
  "How do I talk to a client about reducing equity exposure?",
  "What does my book look like today?",
  "Draft an outreach message for Grace Okafor",
];

export function InboxPage() {
  const dispatch = useDispatch();
  const demo = isDemoMode();
  const [demoThreads, setDemoThreads] = useState<DemoInboxThread[]>(() => [...INBOX_DEMO_THREADS]);
  const [demoThreadId, setDemoThreadId] = useState<string | null>("t1");
  const [demoDraft, setDemoDraft] = useState("");
  const [demoSending, setDemoSending] = useState(false);
  const [newThreadOpen, setNewThreadOpen] = useState(false);
  const [newThreadTitle, setNewThreadTitle] = useState("");

  const [threadId, setThreadId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [streamingReply, setStreamingReply] = useState("");
  const [runStepLabel, setRunStepLabel] = useState<string | null>(null);
  const [hitlPrompt, setHitlPrompt] = useState<{ kind: string; prompt: string } | null>(null);
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [finalPayload, setFinalPayload] = useState<TraceFinalPayload | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const threadIdRef = useRef<string | null>(null);
  const awaitingHitlRef = useRef(false);

  const {
    data: apiThreads = [],
    isLoading: threadsLoading,
    isError: threadsError,
    error: threadsErr,
    isSuccess: threadsOk,
  } = useListThreadsQuery(undefined, { skip: demo });
  const unauthorized =
    !demo &&
    threadsError &&
    typeof threadsErr === "object" &&
    threadsErr !== null &&
    "status" in threadsErr &&
    (threadsErr as { status: number }).status === 401;
  const authed = demo || threadsOk;

  useEffect(() => {
    threadIdRef.current = threadId;
  }, [threadId]);

  const [createThread, { isLoading: creatingThread }] = useCreateThreadMutation();
  const [createThreadError, setCreateThreadError] = useState<string | null>(null);
  const {
    data: messages = [],
    refetch: refetchMessages,
  } = useListMessagesQuery(threadId!, {
    skip: demo || !threadsOk || !threadId,
  });
  const [postMessage] = usePostMessageMutation();
  const [resumeAgent] = useResumeAgentMutation();
  const [confirmPendingCommit] = useConfirmPendingCommitMutation();

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, demo, demoThreads, demoThreadId, demoSending, streamingReply]);

  const streamHandlers = useMemo(
    () => ({
      node_end: (data: unknown) => {
        const d = data as { node?: string; at?: string; label?: string };
        if (d?.node) {
          setTimeline((t) => [...t, { node: d.node as string, at: d.at ?? "" }]);
        }
        if (typeof d?.label === "string" && d.label.trim()) {
          setRunStepLabel(d.label.trim());
        }
      },
      run_step: (data: unknown) => {
        const d = data as { label?: string; phase?: string };
        if (typeof d?.label === "string" && d.label.trim()) {
          setRunStepLabel(d.label.trim());
        }
      },
      needs_input: (data: unknown) => {
        const d = data as { kind?: string; prompt?: string };
        const kind = typeof d?.kind === "string" ? d.kind : "input";
        const prompt =
          typeof d?.prompt === "string" && d.prompt.trim() ? d.prompt.trim() : "Your input is needed to continue.";
        awaitingHitlRef.current = true;
        setHitlPrompt({ kind, prompt });
      },
      assistant_delta: (data: unknown) => {
        const d = data as { delta?: string };
        if (typeof d?.delta === "string" && d.delta) {
          setStreamingReply((s) => s + d.delta);
        }
      },
      commitment_created: () => {
        dispatch(cadenceApi.util.invalidateTags([{ type: "Commitment", id: "LIST" }]));
      },
      person_updated: () => {
        dispatch(cadenceApi.util.invalidateTags([{ type: "Person", id: "LIST" }]));
      },
      tool_executed: (data: unknown) => {
        if (process.env.NODE_ENV === "development") {
          // eslint-disable-next-line no-console -- dev-only companion tool trace
          console.debug("[cadence] tool_executed", data);
        }
      },
      final: (data: unknown) => {
        awaitingHitlRef.current = false;
        setStreamingReply("");
        setRunStepLabel(null);
        setHitlPrompt(null);
        setFinalPayload(data as TraceFinalPayload);
      },
      done: () => {
        setStreamingReply("");
        setRunStepLabel(null);
        setStreamUrl(null);
        const tid = threadIdRef.current;
        if (!awaitingHitlRef.current && tid) void refetchMessages();
      },
    }),
    [dispatch, refetchMessages]
  );

  const onStreamTransportError = useCallback(() => {
    awaitingHitlRef.current = false;
    setStreamingReply("");
    setRunStepLabel(null);
    setHitlPrompt(null);
    setStreamUrl(null);
    const tid = threadIdRef.current;
    if (tid) void refetchMessages();
  }, [refetchMessages]);

  useAuthenticatedSse(streamUrl, streamHandlers, !!streamUrl && !demo, onStreamTransportError);

  const sending = !demo && !!streamUrl;
  const hitlBlocking = !demo && !!hitlPrompt;

  const handleResumeHitl = useCallback(
    async (accept: boolean) => {
      const tid = threadId;
      const prevHitl = hitlPrompt;
      if (!tid || !prevHitl) return;
      awaitingHitlRef.current = false;
      setHitlPrompt(null);
      setTimeline([]);
      setFinalPayload(null);
      setStreamingReply("");
      setRunStepLabel(null);
      try {
        const acc = await resumeAgent({ thread_id: tid, resume: accept }).unwrap();
        setStreamUrl(`${apiBase()}${acc.stream_url}`);
      } catch {
        awaitingHitlRef.current = true;
        setHitlPrompt(prevHitl);
      }
    },
    [threadId, hitlPrompt, resumeAgent]
  );

  const activeDemoThread = demo ? demoThreads.find((t) => t.id === demoThreadId) : undefined;

  const handleCreateThreadApi = useCallback(async () => {
    const title = newThreadTitle.trim() || "Chat";
    setCreateThreadError(null);
    try {
      const row = await createThread({ title }).unwrap();
      setThreadId(row.thread_id);
      setTimeline([]);
      setFinalPayload(null);
      setStreamingReply("");
      setRunStepLabel(null);
      setHitlPrompt(null);
      awaitingHitlRef.current = false;
      setNewThreadOpen(false);
      setNewThreadTitle("");
    } catch (e) {
      setCreateThreadError(createThreadErrorMessage(e));
    }
  }, [createThread, newThreadTitle]);

  const handleSendMessageApi = useCallback(async () => {
    if (!threadId || !draft.trim() || sending || hitlPrompt) return;
    setTimeline([]);
    setFinalPayload(null);
    setStreamingReply("");
    setRunStepLabel(null);
    const acc = await postMessage({ thread_id: threadId, text: draft.trim() }).unwrap();
    setDraft("");
    setStreamUrl(`${apiBase()}${acc.stream_url}`);
    void refetchMessages();
  }, [threadId, draft, sending, hitlPrompt, postMessage, refetchMessages]);

  const handleDemoSend = useCallback(() => {
    if (!demoThreadId || !demoDraft.trim() || demoSending) return;
    const text = demoDraft.trim();
    setDemoDraft("");
    setDemoSending(true);
    const userMsg: DemoInboxMessage = { role: "user", content: text, ts: nowClock() };
    setDemoThreads((ts) =>
      ts.map((t) =>
        t.id === demoThreadId
          ? {
              ...t,
              messages: [...t.messages, userMsg],
              preview: `${text.slice(0, 52)}${text.length > 52 ? "…" : ""}`,
              time: "now",
            }
          : t
      )
    );
    window.setTimeout(() => {
      const assistantMsg: DemoInboxMessage = {
        role: "assistant",
        content: DEMO_INBOX_REPLY,
        ts: nowClock(),
      };
      setDemoThreads((ts) =>
        ts.map((t) => (t.id === demoThreadId ? { ...t, messages: [...t.messages, assistantMsg] } : t))
      );
      setDemoSending(false);
    }, 600);
  }, [demoThreadId, demoDraft, demoSending]);

  const handleDemoNewThread = useCallback(() => {
    const title = newThreadTitle.trim();
    if (!title) return;
    const id = `t_${Date.now()}`;
    const row: DemoInboxThread = {
      id,
      title,
      preview: "New conversation",
      time: "now",
      messages: [],
    };
    setDemoThreads((t) => [row, ...t]);
    setDemoThreadId(id);
    setNewThreadOpen(false);
    setNewThreadTitle("");
  }, [newThreadTitle]);

  useEffect(() => {
    if (!demo && threadsOk && apiThreads.length && threadId === null) {
      setThreadId(apiThreads[0].thread_id);
    }
  }, [demo, threadsOk, apiThreads, threadId]);

  if (!demo && threadsLoading && !threadsError) {
    return (
      <div className="flex h-full min-h-[320px] items-center justify-center bg-[#F0F2F7]">
        <p className="text-[14px] text-[#6B7280]">Loading…</p>
      </div>
    );
  }

  if (!demo && unauthorized) {
    return (
      <div className="box-border min-h-full bg-[#F0F2F7] px-8 py-8">
        <h1 className="m-0 text-[22px] font-bold text-[#0F1B3D]">Inbox</h1>
        <div className="mt-4 max-w-md rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-[14px] text-amber-900">
          Log in to use the inbox, or enable demo mode with{" "}
          <code className="rounded bg-amber-100 px-1">NEXT_PUBLIC_DEMO_MODE=true</code>.
        </div>
        <p className="mt-4 text-[14px]">
          <Link className="font-semibold text-blue-600" href="/login">
            Log in
          </Link>{" "}
          ·{" "}
          <Link className="font-semibold text-blue-600" href="/signup">
            Sign up
          </Link>
        </p>
      </div>
    );
  }

  const threadList = demo
    ? demoThreads.map((t) => ({
        key: t.id,
        title: t.title,
        preview: t.preview,
        time: t.time,
        active: demoThreadId === t.id,
        onSelect: () => {
          setDemoThreadId(t.id);
        },
      }))
    : apiThreads.map((t) => ({
        key: t.thread_id,
        title: t.title || t.thread_id.slice(0, 8),
        preview: t.preview || "—",
        time: formatRelativeThreadTime(t.last_message_at),
        active: threadId === t.thread_id,
        onSelect: () => {
          setThreadId(t.thread_id);
          setStreamUrl(null);
          setStreamingReply("");
          setRunStepLabel(null);
          setHitlPrompt(null);
          awaitingHitlRef.current = false;
          setTimeline([]);
          setFinalPayload(null);
        },
      }));

  const activeTitle = demo ? activeDemoThread?.title : apiThreads.find((x) => x.thread_id === threadId)?.title || threadId?.slice(0, 8);
  const showChat = demo ? !!demoThreadId : !!threadId;

  return (
    <div className="flex h-full min-h-0 flex-1 bg-[#F0F2F7]">
      <aside className="flex w-[260px] shrink-0 flex-col border-r border-[#E5E7EB] bg-white">
        <div className="flex items-center justify-between border-b border-[#F3F4F6] px-[18px] pb-3.5 pt-[22px]">
          <span className="text-[15px] font-bold text-[#0F1B3D]">Threads</span>
          <button
            type="button"
            disabled={!demo && creatingThread}
            onClick={() => {
              setNewThreadOpen(true);
              setNewThreadTitle("");
            }}
            className="cursor-pointer rounded-[7px] border-none bg-[#F3F4F6] px-3 py-1.5 font-sans text-[12px] font-bold text-[#374151] hover:bg-[#E5E7EB] disabled:opacity-50"
          >
            {!demo && creatingThread ? "…" : "+ New"}
          </button>
        </div>
        {!demo && createThreadError ? (
          <div className="mx-3 mt-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[12px] text-red-900">
            {createThreadError}
          </div>
        ) : null}
        <div className="flex-1 overflow-y-auto">
          {!demo && !threadsLoading && apiThreads.length === 0 ? (
            <div className="px-[18px] py-4 text-[13px] text-[#6B7280]">No threads yet.</div>
          ) : null}
          {threadList.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={t.onSelect}
              className={`w-full cursor-pointer border-b border-[#F8F9FB] px-[18px] py-3.5 text-left transition-colors hover:bg-[#F8F9FB] ${
                t.active ? "bg-[#EFF6FF]" : "bg-white"
              }`}
            >
              <div className="mb-1 flex justify-between gap-2">
                <span className="line-clamp-1 flex-1 text-[13px] font-bold text-[#111827]">{t.title}</span>
                <span className="shrink-0 text-[11px] text-[#9CA3AF]">{t.time}</span>
              </div>
              <div className="line-clamp-2 text-[12px] leading-snug text-[#6B7280]">{t.preview}</div>
            </button>
          ))}
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col bg-[#F8F9FB]">
        {showChat ? (
          <>
            <div className="flex shrink-0 items-center justify-between border-b border-[#E5E7EB] bg-white px-7 py-[18px]">
              <div className="min-w-0">
                <div className="text-[15px] font-bold text-[#0F1B3D]">{activeTitle}</div>
                <div className="mt-0.5 text-[11px] text-[#9CA3AF]">
                  Companion · GPT-4.1 · Grounded in your relationship graph
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <div className="h-[7px] w-[7px] rounded-full bg-green-500" />
                <span className="text-[12px] font-semibold text-green-600">Live</span>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-7 py-6">
              {demo && activeDemoThread && activeDemoThread.messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 py-16">
                  <div className="text-[32px]">💬</div>
                  <div className="text-center text-[14px] text-[#9CA3AF]">Ask anything about your book of business</div>
                  <div className="mt-2 flex w-full max-w-[440px] flex-col gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setDemoDraft(s)}
                        className="cursor-pointer rounded-[10px] border border-[#E5E7EB] bg-white px-4 py-2.5 text-left font-sans text-[13px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {!demo && messages.length === 0 && !sending ? (
                <div className="flex flex-col items-center justify-center gap-3 py-16">
                  <div className="text-[32px]">💬</div>
                  <div className="text-center text-[14px] text-[#9CA3AF]">Ask anything about your book of business</div>
                  <div className="mt-2 flex w-full max-w-[440px] flex-col gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setDraft(s)}
                        className="cursor-pointer rounded-[10px] border border-[#E5E7EB] bg-white px-4 py-2.5 text-left font-sans text-[13px] font-medium text-[#374151] hover:bg-[#F9FAFB]"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {demo && activeDemoThread
                ? activeDemoThread.messages.map((m, i) => (
                    <div
                      key={`${m.role}-${i}`}
                      className={`mb-4 flex gap-3 ${m.role === "user" ? "flex-row-reverse" : "flex-row"} items-end`}
                    >
                      {m.role === "assistant" && (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0D1B3E] text-[13px] font-extrabold text-white">
                          C
                        </div>
                      )}
                      <div
                        className={`max-w-[68%] rounded-2xl px-4 py-3 ${
                          m.role === "user"
                            ? "rounded-br-sm bg-[#0D1B3E] text-white"
                            : "rounded-bl-sm border border-[#E5E7EB] bg-white text-[#111827] shadow-sm"
                        }`}
                      >
                        <div className="whitespace-pre-wrap text-[14px] leading-relaxed">{m.content}</div>
                        <div
                          className={`mt-1.5 text-right text-[10px] ${
                            m.role === "user" ? "text-white/50" : "text-black/30"
                          }`}
                        >
                          {m.ts}
                        </div>
                      </div>
                    </div>
                  ))
                : null}

              {!demo
                ? messages.map((m) => (
                    <div
                      key={m.id}
                      className={`mb-4 flex gap-3 ${m.role === "user" ? "flex-row-reverse" : "flex-row"} items-end`}
                    >
                      {m.role !== "user" && (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0D1B3E] text-[13px] font-extrabold text-white">
                          C
                        </div>
                      )}
                      <div
                        className={`max-w-[68%] rounded-2xl px-4 py-3 ${
                          m.role === "user"
                            ? "rounded-br-sm bg-[#0D1B3E] text-white"
                            : "rounded-bl-sm border border-[#E5E7EB] bg-white text-[#111827] shadow-sm"
                        }`}
                      >
                        <div className="whitespace-pre-wrap text-[14px] leading-relaxed">{m.content}</div>
                        <div
                          className={`mt-1.5 text-right text-[10px] ${
                            m.role === "user" ? "text-white/50" : "text-black/30"
                          }`}
                        >
                          {new Date(m.created_at).toLocaleTimeString("en-US", {
                            hour: "numeric",
                            minute: "2-digit",
                            hour12: true,
                          })}
                        </div>
                      </div>
                    </div>
                  ))
                : null}

              {demo && demoSending ? (
                <div className="flex gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0D1B3E] text-[13px] font-extrabold text-white">
                    C
                  </div>
                  <div className="rounded-2xl rounded-bl-sm border border-[#E5E7EB] bg-white px-4 py-3 shadow-sm">
                    <div className="flex gap-1 py-1">
                      <span className="inline-block h-[7px] w-[7px] animate-bounce rounded-full bg-[#9CA3AF] [animation-delay:-0.3s]" />
                      <span className="inline-block h-[7px] w-[7px] animate-bounce rounded-full bg-[#9CA3AF] [animation-delay:-0.15s]" />
                      <span className="inline-block h-[7px] w-[7px] animate-bounce rounded-full bg-[#9CA3AF]" />
                    </div>
                  </div>
                </div>
              ) : null}

              {!demo && sending ? (
                <div className="flex gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0D1B3E] text-[13px] font-extrabold text-white">
                    C
                  </div>
                  {streamingReply ? (
                    <div className="max-w-[68%] rounded-2xl rounded-bl-sm border border-[#E5E7EB] bg-white px-4 py-3 text-[14px] text-[#111827] shadow-sm">
                      <div className="whitespace-pre-wrap leading-relaxed">{streamingReply}</div>
                      <div className="mt-1.5 text-right text-[10px] text-[#9CA3AF]">Streaming…</div>
                    </div>
                  ) : (
                    <div className="rounded-2xl rounded-bl-sm border border-[#E5E7EB] bg-white px-4 py-3 text-[14px] text-[#9CA3AF] shadow-sm">
                      {runStepLabel ?? "Thinking…"}
                    </div>
                  )}
                </div>
              ) : null}

              <div ref={chatEndRef} />
            </div>

            {!demo ? (
              <>
                {hitlPrompt ? (
                  <div className="mx-7 mb-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[14px] text-amber-950">
                    <p className="m-0 font-semibold">Your input is needed</p>
                    <p className="mt-1.5 mb-3 text-[13px] leading-snug">{hitlPrompt.prompt}</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="rounded-lg border border-blue-600 bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                        onClick={() => void handleResumeHitl(true)}
                      >
                        Continue
                      </button>
                      <button
                        type="button"
                        className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#374151]"
                        onClick={() => void handleResumeHitl(false)}
                      >
                        Skip web search
                      </button>
                    </div>
                  </div>
                ) : null}
                <TracePanel timeline={timeline} finalPayload={finalPayload} />
                {finalPayload?.pending_commit ? (
                  <div className="mx-7 mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-[14px]">
                    <span className="text-[#111827]">
                      Save commitment: <strong>{finalPayload.pending_commit.title}</strong>
                    </span>
                    <button
                      type="button"
                      className="rounded-lg border border-blue-600 bg-blue-600 px-3 py-1 text-xs font-semibold text-white"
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
                      className="rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] px-3 py-1 text-xs font-medium text-[#374151]"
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
              </>
            ) : null}

            <div className="flex shrink-0 items-center gap-3 border-t border-[#E5E7EB] bg-white px-6 py-4">
              <input
                type="text"
                value={demo ? demoDraft : draft}
                onChange={(e) => (demo ? setDemoDraft(e.target.value) : setDraft(e.target.value))}
                placeholder="Ask about a client, log an interaction, or request research…"
                disabled={demo ? demoSending : sending || hitlBlocking}
                className="min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-[#F8F9FB] px-4 py-3 font-sans text-[14px] text-[#111827] outline-none ring-blue-600/20 focus:border-blue-600 focus:ring-4"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (demo) void handleDemoSend();
                    else void handleSendMessageApi();
                  }
                }}
              />
              <button
                type="button"
                onClick={() => (demo ? void handleDemoSend() : void handleSendMessageApi())}
                disabled={
                  demo
                    ? demoSending || !demoDraft.trim()
                    : sending || hitlBlocking || !draft.trim() || !threadId
                }
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border-none bg-[#0D1B3E] text-white opacity-100 hover:bg-[#152a5c] disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="Send"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10">
            <div className="text-[32px]">💬</div>
            <div className="text-center text-[14px] text-[#9CA3AF]">Select a thread or create a new one to start chatting.</div>
          </div>
        )}
      </section>

      {newThreadOpen ? (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40"
          role="presentation"
          onClick={() => setNewThreadOpen(false)}
        >
          <div
            className="w-[420px] max-w-[90vw] rounded-2xl bg-white p-8 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-thread-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div id="new-thread-title" className="mb-4 text-[16px] font-bold text-[#0F1B3D]">
              New thread
            </div>
            <input
              className="box-border w-full rounded-lg border border-[#E5E7EB] px-3.5 py-2.5 font-sans text-[14px] outline-none focus:border-blue-600"
              placeholder="Thread title (e.g. 'Grace Okafor — university call')"
              value={newThreadTitle}
              onChange={(e) => setNewThreadTitle(e.target.value)}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (demo) handleDemoNewThread();
                  else void handleCreateThreadApi();
                }
              }}
            />
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => (demo ? handleDemoNewThread() : void handleCreateThreadApi())}
                disabled={!demo && creatingThread}
                className="cursor-pointer rounded-lg border-none bg-[#0D1B3E] px-5 py-2.5 font-sans text-[14px] font-semibold text-white hover:bg-[#152a5c] disabled:opacity-50"
              >
                {demo ? "Create thread" : creatingThread ? "…" : "Create thread"}
              </button>
              <button
                type="button"
                onClick={() => setNewThreadOpen(false)}
                className="cursor-pointer rounded-lg border-none bg-[#F3F4F6] px-5 py-2.5 font-sans text-[14px] font-semibold text-[#374151]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

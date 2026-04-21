"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { apiBase } from "@/lib/clientConfig";
import { clearSession, getAccessToken } from "@/lib/session";

type ThreadRow = {
  thread_id: string;
  title: string | null;
  last_message_at: string | null;
};

type MessageRow = {
  id: string;
  role: string;
  content: string;
  created_at: string;
};

export default function InboxPage() {
  const token = useRef<string | null>(null);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [threads, setThreads] = useState<ThreadRow[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [draft, setDraft] = useState("");
  const [streamLines, setStreamLines] = useState<string[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  const authHeaders = useCallback(() => {
    const t = token.current;
    if (!t) return null;
    return { Authorization: `Bearer ${t}` };
  }, []);

  const loadThreads = useCallback(async () => {
    const h = authHeaders();
    if (!h) return;
    const res = await fetch(`${apiBase()}/chat/threads`, { headers: h });
    if (res.status === 401) {
      clearSession();
      token.current = null;
      setAuthed(false);
      setStatus("Session expired — log in again.");
      return;
    }
    if (!res.ok) return;
    const data = (await res.json()) as ThreadRow[];
    setThreads(data);
  }, [authHeaders]);

  const loadMessages = useCallback(
    async (id: string) => {
      const h = authHeaders();
      if (!h) return;
      const res = await fetch(`${apiBase()}/chat/threads/${id}/messages`, { headers: h });
      if (!res.ok) return;
      setMessages((await res.json()) as MessageRow[]);
    },
    [authHeaders]
  );

  useEffect(() => {
    const t = getAccessToken();
    token.current = t;
    if (!t) {
      setStatus("Log in to use the inbox.");
      setAuthed(false);
      return;
    }
    setAuthed(true);
    void loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    if (threadId) void loadMessages(threadId);
  }, [threadId, loadMessages]);

  async function createThread() {
    const h = authHeaders();
    if (!h) return;
    const res = await fetch(`${apiBase()}/chat/threads`, {
      method: "POST",
      headers: { ...h, "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Chat" }),
    });
    if (!res.ok) return;
    const row = (await res.json()) as { thread_id: string };
    await loadThreads();
    setThreadId(row.thread_id);
    setMessages([]);
  }

  async function sendMessage() {
    const h = authHeaders();
    if (!h || !threadId || !draft.trim()) return;
    setStreamLines([]);
    const res = await fetch(`${apiBase()}/chat/messages`, {
      method: "POST",
      headers: { ...h, "Content-Type": "application/json" },
      body: JSON.stringify({ thread_id: threadId, text: draft.trim() }),
    });
    if (!res.ok) return;
    const acc = (await res.json()) as { run_id: string; stream_url: string };
    setDraft("");
    await loadMessages(threadId);

    const url = `${apiBase()}${acc.stream_url}`;
    const es = new EventSource(url);
    es.addEventListener("node_start", (ev) => {
      setStreamLines((s) => [...s, `node_start: ${ev.data}`]);
    });
    es.addEventListener("final", (ev) => {
      setStreamLines((s) => [...s, `final: ${ev.data}`]);
    });
    es.addEventListener("done", () => {
      es.close();
      void loadMessages(threadId);
    });
    es.onerror = () => {
      es.close();
    };
  }

  if (authed === null) {
    return (
      <main>
        <h1>Inbox</h1>
        <p>Loading…</p>
      </main>
    );
  }

  if (!authed) {
    return (
      <main>
        <h1>Inbox</h1>
        <p>{status}</p>
        <p>
          <Link href="/login">Log in</Link> · <Link href="/signup">Sign up</Link>
        </p>
        <p>
          <Link href="/">Home</Link>
        </p>
      </main>
    );
  }

  return (
    <main style={{ display: "grid", gridTemplateColumns: "220px 1fr", gap: 24, alignItems: "start" }}>
      <section>
        <h2 style={{ marginTop: 0 }}>Threads</h2>
        <button type="button" onClick={() => void createThread()}>
          New thread
        </button>
        <ul style={{ listStyle: "none", padding: 0 }}>
          {threads.map((t) => (
            <li key={t.thread_id} style={{ margin: "8px 0" }}>
              <button
                type="button"
                onClick={() => setThreadId(t.thread_id)}
                style={{
                  fontWeight: threadId === t.thread_id ? 700 : 400,
                  textAlign: "left",
                  width: "100%",
                }}
              >
                {t.title || t.thread_id.slice(0, 8)}
              </button>
            </li>
          ))}
        </ul>
        <p>
          <Link href="/">Home</Link>
        </p>
      </section>
      <section>
        <h1 style={{ marginTop: 0 }}>Inbox</h1>
        {!threadId ? (
          <p>Select or create a thread.</p>
        ) : (
          <>
            <div
              style={{
                border: "1px solid #ccc",
                borderRadius: 8,
                padding: 12,
                minHeight: 240,
                marginBottom: 12,
                overflowY: "auto",
                maxHeight: 420,
              }}
            >
              {messages.map((m) => (
                <div key={m.id} style={{ marginBottom: 12 }}>
                  <strong>{m.role}</strong>
                  <div style={{ whiteSpace: "pre-wrap" }}>{m.content}</div>
                </div>
              ))}
            </div>
            {streamLines.length > 0 ? (
              <pre
                style={{
                  fontSize: 12,
                  background: "#f6f6f6",
                  padding: 8,
                  borderRadius: 6,
                  maxHeight: 160,
                  overflow: "auto",
                }}
              >
                {streamLines.join("\n")}
              </pre>
            ) : null}
            <div style={{ display: "flex", gap: 8 }}>
              <input
                style={{ flex: 1 }}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Message…"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
              />
              <button type="button" onClick={() => void sendMessage()}>
                Send
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

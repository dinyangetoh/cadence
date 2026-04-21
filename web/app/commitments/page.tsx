"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import { useCallback, useEffect, useState } from "react";

import { apiBase } from "@/lib/clientConfig";
import { clearSession, getAccessToken } from "@/lib/session";

type CommitmentRow = {
  id: string;
  title: string;
  type: string;
  priority: string;
  due_date: string | null;
  status: string;
  notes: string | null;
};

export default function CommitmentsPage() {
  const [token, setTok] = useState<string | null>(null);
  const [items, setItems] = useState<CommitmentRow[]>([]);
  const [brief, setBrief] = useState<string | null>(null);
  const [briefDay, setBriefDay] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const auth = useCallback(
    (t: string) => ({
      Authorization: `Bearer ${t}`,
    }),
    []
  );

  const load = useCallback(
    async (t: string) => {
      const [cRes, bRes] = await Promise.all([
        fetch(`${apiBase()}/commitments?status_filter=open`, { headers: auth(t) }),
        fetch(`${apiBase()}/briefs/today`, { headers: auth(t) }),
      ]);
      if (cRes.status === 401 || bRes.status === 401) {
        clearSession();
        setTok(null);
        setErr("Session expired.");
        return;
      }
      if (cRes.ok) {
        setItems((await cRes.json()) as CommitmentRow[]);
      }
      if (bRes.ok) {
        const b = (await bRes.json()) as { has_brief: boolean; day?: string; body?: string };
        if (b.has_brief && b.body) {
          setBrief(b.body);
          setBriefDay(b.day ?? null);
        } else {
          setBrief(null);
          setBriefDay(null);
        }
      }
      setErr(null);
    },
    [auth]
  );

  useEffect(() => {
    const t = getAccessToken();
    setTok(t);
    if (t) void load(t);
  }, [load]);

  async function connectCalendar() {
    const t = getAccessToken();
    if (!t) return;
    const res = await fetch(`${apiBase()}/calendar/google/start`, {
      method: "POST",
      headers: { ...auth(t), "Content-Type": "application/json" },
    });
    if (!res.ok) {
      setErr("Could not start Google Calendar connect.");
      return;
    }
    const data = (await res.json()) as { url: string };
    window.location.href = data.url;
  }

  async function addCommitment(e: FormEvent) {
    e.preventDefault();
    const t = getAccessToken();
    if (!t || !title.trim()) return;
    const payload: Record<string, string | null> = { title: title.trim() };
    if (due) payload.due_date = due;
    const res = await fetch(`${apiBase()}/commitments`, {
      method: "POST",
      headers: { ...auth(t), "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      setErr("Could not add commitment.");
      return;
    }
    setTitle("");
    setDue("");
    void load(t);
  }

  if (!token) {
    return (
      <main>
        <h1>Commitments</h1>
        <p>Log in to manage commitments and see your brief.</p>
        <p>
          <Link href="/login">Log in</Link>
        </p>
        <Link href="/">Home</Link>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 560 }}>
      <h1>Commitments</h1>
      {err ? <p style={{ color: "crimson" }}>{err}</p> : null}

      <section
        style={{
          border: "1px solid #ccc",
          borderRadius: 8,
          padding: 12,
          marginBottom: 20,
          background: "#fafafa",
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Today&apos;s brief</h2>
        {brief ? (
          <>
            {briefDay ? <p style={{ fontSize: 13, color: "#666", marginTop: 0 }}>Day: {briefDay}</p> : null}
            <pre style={{ whiteSpace: "pre-wrap", fontFamily: "system-ui", margin: 0 }}>{brief}</pre>
          </>
        ) : (
          <p style={{ margin: 0, color: "#666" }}>
            No brief stored for today yet. Run the worker with SQS or trigger a cron brief job.
          </p>
        )}
      </section>

      <p>
        <button type="button" onClick={() => void connectCalendar()}>
          Connect Google Calendar
        </button>
      </p>

      <h2>Open commitments</h2>
      <ul style={{ paddingLeft: 20 }}>
        {items.map((c) => (
          <li key={c.id} style={{ marginBottom: 8 }}>
            <strong>{c.title}</strong>
            {c.due_date ? ` — due ${c.due_date}` : ""} ({c.priority})
          </li>
        ))}
      </ul>

      <h3>Add</h3>
      <form onSubmit={(e) => void addCommitment(e)} style={{ display: "grid", gap: 8, maxWidth: 360 }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" required />
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <button type="submit">Save</button>
      </form>

      <p style={{ marginTop: 24 }}>
        <Link href="/">Home</Link> · <Link href="/inbox">Inbox</Link> · <Link href="/people">People</Link>
      </p>
    </main>
  );
}

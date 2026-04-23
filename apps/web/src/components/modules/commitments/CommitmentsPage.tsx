"use client";

import type { FormEvent } from "react";
import Link from "next/link";
import { useState } from "react";

import {
  useListCommitmentsQuery,
  useTodayBriefQuery,
  useCreateCommitmentMutation,
  useGoogleCalendarStartMutation,
} from "@/store/api/cadenceApi";

export function CommitmentsPage() {
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const {
    data: items = [],
    isLoading: commitmentsLoading,
    isError: commitmentsError,
    error: commitmentsErr,
    isSuccess: commitmentsOk,
  } = useListCommitmentsQuery({ statusFilter: "open" });
  const unauthorized =
    commitmentsError &&
    typeof commitmentsErr === "object" &&
    commitmentsErr !== null &&
    "status" in commitmentsErr &&
    (commitmentsErr as { status: number }).status === 401;
  const authed = commitmentsOk;
  const { data: briefData } = useTodayBriefQuery(undefined, { skip: !authed });
  const [createCommitment] = useCreateCommitmentMutation();
  const [googleStart, { isLoading: calendarLoading }] = useGoogleCalendarStartMutation();

  const brief = briefData?.has_brief && briefData.body ? briefData.body : null;
  const briefDay = briefData?.day ?? null;

  async function connectCalendar() {
    setErr(null);
    try {
      const data = await googleStart().unwrap();
      window.location.href = data.url;
    } catch {
      setErr("Could not start Google Calendar connect.");
    }
  }

  async function addCommitment(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setErr(null);
    const payload = {
      title: title.trim(),
      type: "personal",
      priority: "medium" as const,
      ...(due ? { due_date: due } : {}),
    };
    try {
      await createCommitment(payload).unwrap();
      setTitle("");
      setDue("");
    } catch {
      setErr("Could not add commitment.");
    }
  }

  if (commitmentsLoading && !commitmentsError) {
    return (
      <main>
        <h1>Commitments</h1>
        <p className="text-cadence-muted">Loading…</p>
      </main>
    );
  }

  if (!authed || unauthorized) {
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
    <main className="max-w-xl">
      <h1>Commitments</h1>
      {err ? <p className="text-red-600">{err}</p> : null}

      <section className="mb-5 rounded-lg border border-cadence-border bg-stone-50 p-3">
        <h2 className="mt-0 text-lg">Today&apos;s brief</h2>
        {brief ? (
          <>
            {briefDay ? <p className="mt-0 text-[13px] text-slate-600">Day: {briefDay}</p> : null}
            <pre className="m-0 whitespace-pre-wrap font-sans text-sm">{brief}</pre>
          </>
        ) : (
          <p className="m-0 text-slate-600">
            No brief stored for today yet. Run the worker with SQS or trigger a cron brief job.
          </p>
        )}
      </section>

      <p>
        <button
          type="button"
          onClick={() => void connectCalendar()}
          disabled={calendarLoading}
          className="rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface px-4 py-2 text-sm hover:bg-cadence-bg disabled:opacity-50"
        >
          Connect Google Calendar
        </button>
      </p>

      <h2 className="mt-6">Open commitments</h2>
      <ul className="pl-5">
        {items.map((c) => (
          <li key={c.id} className="mb-2">
            <strong>{c.title}</strong>
            {c.due_date ? ` — due ${c.due_date}` : ""} ({c.priority})
          </li>
        ))}
      </ul>

      <h3 className="mt-6">Add</h3>
      <form onSubmit={(e) => void addCommitment(e)} className="grid max-w-xs gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title"
          required
          className="rounded border border-cadence-border px-2 py-1.5 text-sm"
        />
        <input
          type="date"
          value={due}
          onChange={(e) => setDue(e.target.value)}
          className="rounded border border-cadence-border px-2 py-1.5 text-sm"
        />
        <button
          type="submit"
          className="rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface px-4 py-2 text-sm hover:bg-cadence-bg"
        >
          Save
        </button>
      </form>

      <p className="mt-6">
        <Link href="/">Home</Link> · <Link href="/inbox">Inbox</Link> · <Link href="/people">People</Link>
      </p>
    </main>
  );
}

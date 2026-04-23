"use client";

import Link from "next/link";

import { useListPeopleQuery } from "@/store/api/cadenceApi";

function healthBadgeClass(h: string) {
  if (h === "ok") return "bg-green-100 text-green-800";
  if (h === "due") return "bg-yellow-100 text-yellow-900";
  if (h === "overdue") return "bg-red-100 text-red-800";
  return "bg-gray-100 text-gray-600";
}

export function PeoplePage() {
  const {
    data: people = [],
    isLoading,
    isError: peopleError,
    error,
    isSuccess: peopleOk,
  } = useListPeopleQuery();
  const unauthorized =
    peopleError &&
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error as { status: number }).status === 401;
  const authed = peopleOk;

  const errMsg = peopleError && !unauthorized ? ((error as { data?: { detail?: string } })?.data?.detail ?? "Could not load people.") : null;

  if (isLoading && !peopleError) {
    return (
      <main>
        <h1>People</h1>
        <p className="text-cadence-muted">Loading…</p>
      </main>
    );
  }

  if (!authed || unauthorized) {
    return (
      <main>
        <h1>People</h1>
        <p>Log in to see your people.</p>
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
    <main>
      <h1>People</h1>
      {errMsg ? <p className="text-red-600">{errMsg}</p> : null}
      <ul className="m-0 max-w-[480px] list-none p-0">
        {people.map((p) => (
          <li key={p.id} className="mb-3 rounded-lg border border-cadence-border bg-cadence-surface p-3">
            <div className="flex flex-wrap items-center gap-2">
              <strong>{p.name}</strong>
              <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${healthBadgeClass(p.health)}`}>
                {p.health}
              </span>
              <span className="text-sm text-slate-600">
                {p.relationship_type} · priority {p.priority} · every {p.contact_cadence_days}d
              </span>
            </div>
            {p.last_contact_date ? (
              <div className="mt-1.5 text-sm">Last contact: {p.last_contact_date}</div>
            ) : (
              <div className="mt-1.5 text-sm text-slate-500">Last contact: unknown</div>
            )}
            {p.notes ? <div className="mt-1.5 whitespace-pre-wrap text-sm">{p.notes}</div> : null}
          </li>
        ))}
      </ul>
      {people.length === 0 && !errMsg ? (
        <p>No people yet — add some via the API or mention names in chat.</p>
      ) : null}
      <p className="mt-6">
        <Link href="/">Home</Link> · <Link href="/inbox">Inbox</Link>
      </p>
    </main>
  );
}

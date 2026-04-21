"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { useCallback, useEffect, useState } from "react";

import { apiBase } from "@/lib/clientConfig";
import { clearSession, getAccessToken } from "@/lib/session";

type PersonRow = {
  id: string;
  name: string;
  relationship_type: string;
  priority: string;
  contact_cadence_days: number;
  last_contact_date: string | null;
  health: string;
  notes: string | null;
};

function healthStyle(h: string): CSSProperties {
  const base: CSSProperties = {
    display: "inline-block",
    padding: "2px 8px",
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 600,
  };
  if (h === "ok") return { ...base, background: "#dcfce7", color: "#166534" };
  if (h === "due") return { ...base, background: "#fef9c3", color: "#854d0e" };
  if (h === "overdue") return { ...base, background: "#fee2e2", color: "#991b1b" };
  return { ...base, background: "#f3f4f6", color: "#374151" };
}

export default function PeoplePage() {
  const [token, setTokenState] = useState<string | null>(null);
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (t: string) => {
    const res = await fetch(`${apiBase()}/people`, {
      headers: { Authorization: `Bearer ${t}` },
    });
    if (res.status === 401) {
      clearSession();
      setTokenState(null);
      setError("Session expired.");
      return;
    }
    if (!res.ok) {
      setError("Could not load people.");
      return;
    }
    setPeople((await res.json()) as PersonRow[]);
    setError(null);
  }, []);

  useEffect(() => {
    const t = getAccessToken();
    setTokenState(t);
    if (t) void load(t);
  }, [load]);

  if (!token) {
    return (
      <main>
        <h1>People</h1>
        <p>Log in to see your orbit.</p>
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
      {error ? <p style={{ color: "crimson" }}>{error}</p> : null}
      <ul style={{ listStyle: "none", padding: 0 }}>
        {people.map((p) => (
          <li
            key={p.id}
            style={{
              border: "1px solid #ddd",
              borderRadius: 8,
              padding: 12,
              marginBottom: 12,
              maxWidth: 480,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <strong>{p.name}</strong>
              <span style={healthStyle(p.health)}>{p.health}</span>
              <span style={{ color: "#666", fontSize: 14 }}>
                {p.relationship_type} · priority {p.priority} · every {p.contact_cadence_days}d
              </span>
            </div>
            {p.last_contact_date ? (
              <div style={{ fontSize: 14, marginTop: 6 }}>Last contact: {p.last_contact_date}</div>
            ) : (
              <div style={{ fontSize: 14, marginTop: 6, color: "#666" }}>Last contact: unknown</div>
            )}
            {p.notes ? (
              <div style={{ fontSize: 14, marginTop: 6, whiteSpace: "pre-wrap" }}>{p.notes}</div>
            ) : null}
          </li>
        ))}
      </ul>
      {people.length === 0 && !error ? <p>No people yet — add some via the API or mention names in chat.</p> : null}
      <p>
        <Link href="/">Home</Link> · <Link href="/inbox">Inbox</Link>
      </p>
    </main>
  );
}

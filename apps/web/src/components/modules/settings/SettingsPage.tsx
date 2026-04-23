"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useGetModelOverridesQuery, usePatchModelOverridesMutation } from "@/store/api/cadenceApi";

const AGENT_KEYS = [
  "concierge",
  "memory",
  "intelligence",
  "companion",
  "research",
  "nudge",
  "quality",
] as const;

type AgentKey = (typeof AGENT_KEYS)[number];

function emptyFields(): Record<AgentKey, string> {
  return Object.fromEntries(AGENT_KEYS.map((k) => [k, ""])) as Record<AgentKey, string>;
}

export function SettingsPage() {
  const [fields, setFields] = useState<Record<AgentKey, string>>(emptyFields);
  const [status, setStatus] = useState<string | null>(null);

  const {
    data,
    isLoading,
    isError: settingsError,
    error: settingsErr,
    isSuccess: settingsOk,
  } = useGetModelOverridesQuery();
  const unauthorized =
    settingsError &&
    typeof settingsErr === "object" &&
    settingsErr !== null &&
    "status" in settingsErr &&
    (settingsErr as { status: number }).status === 401;
  const authed = settingsOk;
  const [patchSettings, { isLoading: saving }] = usePatchModelOverridesMutation();

  useEffect(() => {
    if (!data?.model_overrides) return;
    const mo = data.model_overrides as Record<string, unknown>;
    setFields(
      Object.fromEntries(
        AGENT_KEYS.map((k) => [k, typeof mo[k] === "string" ? (mo[k] as string) : ""])
      ) as Record<AgentKey, string>
    );
  }, [data]);

  async function save() {
    setStatus(null);
    const patch: Record<string, string> = {};
    for (const k of AGENT_KEYS) {
      patch[k] = fields[k].trim();
    }
    try {
      const body = await patchSettings({ model_overrides: patch }).unwrap();
      const mo = (body.model_overrides ?? {}) as Record<string, unknown>;
      setFields(
        Object.fromEntries(
          AGENT_KEYS.map((k) => [k, typeof mo[k] === "string" ? (mo[k] as string) : ""])
        ) as Record<AgentKey, string>
      );
      setStatus("Saved.");
    } catch {
      setStatus("Save failed.");
    }
  }

  if (isLoading && !settingsError) {
    return (
      <main>
        <h1>Settings</h1>
        <p className="text-cadence-muted">Loading…</p>
      </main>
    );
  }

  if (!authed || unauthorized) {
    return (
      <main>
        <h1>Settings</h1>
        <p>Log in to edit model overrides.</p>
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
    <main className="max-w-lg">
      <h1>Settings</h1>
      <p className="text-sm text-slate-500">
        Optional per-agent model names override server defaults. Leave blank to use the API default.
      </p>
      {isLoading && !data ? <p className="text-sm text-cadence-muted">Loading…</p> : null}
      {AGENT_KEYS.map((key) => (
        <div key={key} className="mb-3">
          <label className="mb-1 block text-sm font-semibold">{key}</label>
          <input
            className="w-full rounded-[var(--radius-cadence)] border border-cadence-border px-2 py-2 text-sm outline-none focus:border-cadence-accent"
            value={fields[key]}
            onChange={(e) => setFields((f) => ({ ...f, [key]: e.target.value }))}
            placeholder="e.g. gpt-4o-mini"
            autoComplete="off"
          />
        </div>
      ))}
      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface px-4 py-2 text-sm font-medium hover:bg-cadence-bg disabled:opacity-50"
        >
          Save
        </button>
        {status ? <span className="text-sm">{status}</span> : null}
      </div>
      <p className="mt-6">
        <Link href="/inbox">Inbox</Link> · <Link href="/">Home</Link>
      </p>
    </main>
  );
}

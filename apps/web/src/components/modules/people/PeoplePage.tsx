"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { TopBar } from "@/components/modules/shell/TopBar";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { apiBase, isDemoMode } from "@/lib/clientConfig";
import { consumeChatSseToText } from "@/lib/consumeChatSseToText";
import type { NestPersonInteractionRow } from "@/lib/nestContract";
import { CLIENTS } from "@/lib/mockData";
import { clientToPeopleCard, personToPeopleCard, type PeopleCardModel } from "@/lib/peopleViewModel";
import {
  useCreatePersonInteractionMutation,
  useCreatePersonMutation,
  useCreateThreadMutation,
  useListPeopleQuery,
  useListPersonInteractionsQuery,
  usePostMessageMutation,
} from "@/store/api/cadenceApi";

const fmt = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M` : `$${(n / 1_000).toFixed(0)}K`);

function demoDraftTemplate(row: PeopleCardModel): string {
  const first = row.name.split(" ")[0] ?? row.name;
  return `Hi ${first},\n\nI wanted to reach out personally regarding ${
    row.lifeContext ? "your upcoming priorities" : "your portfolio"
  } and make sure we stay aligned. Happy to find a time that works this week.\n\nBest,\nMichael`;
}

function outreachDraftUserPrompt(person: PeopleCardModel, interactions: NestPersonInteractionRow[]): string {
  const lines = interactions
    .slice(0, 12)
    .map((ix) => {
      const d = ix.occurred_at ? String(ix.occurred_at).slice(0, 10) : "?";
      return `- ${d}: ${ix.summary}`;
    })
    .join("\n");
  return [
    `Write a concise professional outreach email (2-4 short paragraphs) to ${person.name}.`,
    `Context: relationship type ${person.company}, book risk ${person.risk}, priority ${person.priorityLabel}, AUM about ${fmt(person.aum)}.`,
    "Use only facts supported by the interaction log below; do not invent meetings, amounts, or personal details.",
    "End with a generic sign-off (Best, / Thanks,) without inventing a sender name.",
    interactions.length
      ? `Recent interactions:\n${lines}`
      : "No recent interactions are on file; write a neutral check-in that does not claim specific past events.",
  ].join("\n\n");
}

function ContactBadge({ status }: { status: "ok" | "overdue" }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
        status === "overdue" ? "bg-red-50 text-red-500" : "bg-green-50 text-green-600"
      }`}
    >
      contact: {status}
    </span>
  );
}

function BookBadge({ risk }: { risk: PeopleCardModel["risk"] }) {
  const map = {
    red: "bg-red-50 text-red-500",
    amber: "bg-amber-50 text-amber-700",
    green: "bg-green-50 text-green-600",
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${map[risk]}`}>book: {risk}</span>
  );
}

function avatarColors(risk: PeopleCardModel["risk"]) {
  if (risk === "red") return { bg: "#FEF2F2", fg: "#EF4444" };
  if (risk === "amber") return { bg: "#FFFBEB", fg: "#D97706" };
  return { bg: "#F0FDF4", fg: "#16A34A" };
}

export function PeoplePage() {
  const demo = isDemoMode();
  const searchParams = useSearchParams();
  const highlightId = searchParams.get("c");
  const [view, setView] = useState<"cards" | "table">("cards");
  const [filter, setFilter] = useState<"all" | "red" | "amber" | "green">("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"risk" | "aum" | "contact">("risk");
  const [draftRow, setDraftRow] = useState<PeopleCardModel | null>(null);
  const [draftText, setDraftText] = useState("");
  const [draftGenerating, setDraftGenerating] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const draftAbortRef = useRef<AbortController | null>(null);
  const [stubModal, setStubModal] = useState<"log" | "import" | "add" | null>(null);
  const [addName, setAddName] = useState("");
  const [addRelationship, setAddRelationship] = useState("client");
  const [addNotes, setAddNotes] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [logPersonId, setLogPersonId] = useState("");
  const [logSummary, setLogSummary] = useState("");
  const [logError, setLogError] = useState<string | null>(null);
  const [createPerson, { isLoading: creatingPerson }] = useCreatePersonMutation();
  const [createInteraction, { isLoading: logging }] = useCreatePersonInteractionMutation();
  const [createThread] = useCreateThreadMutation();
  const [postMessage] = usePostMessageMutation();

  const { data: people = [], isLoading, isError: peopleError, error } = useListPeopleQuery(undefined, {
    skip: demo,
  });

  const draftPersonId = draftRow && !demo ? draftRow.id : "";
  const { data: interactions = [] } = useListPersonInteractionsQuery(draftPersonId, {
    skip: !draftPersonId || demo,
  });

  const unauthorized =
    !demo &&
    peopleError &&
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error as { status: number }).status === 401;

  const rows: PeopleCardModel[] = useMemo(() => {
    if (demo) return CLIENTS.map(clientToPeopleCard);
    return people.map(personToPeopleCard);
  }, [demo, people]);

  const filtered = useMemo(() => {
    let list = rows
      .filter((c) => (filter === "all" ? true : c.risk === filter))
      .filter((c) => c.name.toLowerCase().includes(search.toLowerCase()));
    list = [...list].sort((a, b) => {
      if (sort === "risk") {
        const o: Record<PeopleCardModel["risk"], number> = { red: 0, amber: 1, green: 2 };
        return o[a.risk] - o[b.risk] || b.aum - a.aum;
      }
      if (sort === "aum") return b.aum - a.aum;
      return (b.lastContactDays ?? 0) - (a.lastContactDays ?? 0);
    });
    return list;
  }, [rows, filter, search, sort]);

  useEffect(() => {
    if (!highlightId || typeof document === "undefined") return;
    const el = document.querySelector(`[data-client-highlight="${CSS.escape(highlightId)}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [highlightId, filtered, view]);

  const totalAum = rows.reduce((s, c) => s + c.aum, 0);

  useEffect(() => {
    if (!draftRow) {
      draftAbortRef.current?.abort();
      draftAbortRef.current = null;
      setDraftText("");
      setDraftError(null);
      setDraftGenerating(false);
      return;
    }
    if (demo) {
      setDraftText(demoDraftTemplate(draftRow));
      setDraftError(null);
      return;
    }
    setDraftText("");
    setDraftError(null);
  }, [draftRow, demo]);

  const errMsg =
    !demo && peopleError && !unauthorized
      ? ((error as { data?: { detail?: string } })?.data?.detail ?? "Could not load people.")
      : null;

  async function submitAddPerson() {
    if (!addName.trim()) {
      setAddError("Name is required.");
      return;
    }
    setAddError(null);
    try {
      await createPerson({
        name: addName.trim(),
        relationship_type: addRelationship,
        priority: "medium",
        contact_cadence_days: 30,
        notes: addNotes.trim() || null,
      }).unwrap();
      setAddName("");
      setAddNotes("");
      setAddRelationship("client");
      setStubModal(null);
    } catch {
      setAddError("Could not create person.");
    }
  }

  async function handleGenerateDraft() {
    if (!draftRow || demo) return;
    draftAbortRef.current?.abort();
    draftAbortRef.current = new AbortController();
    const signal = draftAbortRef.current.signal;
    setDraftGenerating(true);
    setDraftError(null);
    setDraftText("");
    try {
      const thread = await createThread({ title: `Outreach: ${draftRow.name}` }).unwrap();
      const prompt = outreachDraftUserPrompt(draftRow, interactions);
      const { stream_url } = await postMessage({ thread_id: thread.thread_id, text: prompt }).unwrap();
      const text = await consumeChatSseToText(`${apiBase()}${stream_url}`, {
        signal,
        onAssistantDelta: (delta) => {
          setDraftText((s) => s + delta);
        },
      });
      setDraftText(text);
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
      setDraftError(e instanceof Error ? e.message : "Could not generate draft.");
    } finally {
      setDraftGenerating(false);
    }
  }

  async function submitLogNote() {
    if (!logPersonId) {
      setLogError("Select a person.");
      return;
    }
    if (!logSummary.trim()) {
      setLogError("Enter a summary.");
      return;
    }
    setLogError(null);
    try {
      await createInteraction({
        personId: logPersonId,
        body: { summary: logSummary.trim(), channel: "web" },
      }).unwrap();
      setLogSummary("");
      setStubModal(null);
    } catch {
      setLogError("Could not save interaction.");
    }
  }

  if (!demo && isLoading && !peopleError) {
    return (
      <main className="box-border min-h-full bg-[#F0F2F7] px-8 py-8">
        <h1 className="m-0 text-[22px] font-bold text-[#0F1B3D]">People</h1>
        <p className="text-[14px] text-[#6B7280]">Loading…</p>
      </main>
    );
  }

  if (!demo && unauthorized) {
    return (
      <main className="box-border min-h-full bg-[#F0F2F7] px-8 py-8">
        <h1 className="m-0 text-[22px] font-bold text-[#0F1B3D]">People</h1>
        <p className="text-[14px] text-[#374151]">Log in to see your people, or set NEXT_PUBLIC_DEMO_MODE=true for mock data.</p>
        <p className="mt-2 text-[14px]">
          <Link className="font-semibold text-blue-600" href="/login">
            Log in
          </Link>{" "}
          ·{" "}
          <Link className="font-semibold text-blue-600" href="/signup">
            Sign up
          </Link>
        </p>
      </main>
    );
  }

  return (
    <div className="box-border min-h-full bg-[#F0F2F7] pb-10">
      <TopBar
        title="People"
        subtitle={`${rows.length} clients · ${fmt(totalAum)} total AUM`}
        actions={
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => {
                setLogPersonId(people[0]?.id ?? "");
                setLogSummary("");
                setLogError(null);
                setStubModal("log");
              }}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 font-sans text-[13px] font-semibold text-[#374151] hover:bg-[#F9FAFB]"
            >
              Log note
            </button>
            <button
              type="button"
              onClick={() => setStubModal("import")}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 font-sans text-[13px] font-semibold text-[#374151] hover:bg-[#F9FAFB]"
            >
              Import CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setAddName("");
                setAddNotes("");
                setAddRelationship("client");
                setAddError(null);
                setStubModal("add");
              }}
              className="cursor-pointer rounded-lg border-none bg-blue-600 px-[18px] py-2 font-sans text-[13px] font-semibold text-white hover:bg-blue-700"
            >
              + Add client
            </button>
          </div>
        }
      />

      {errMsg ? <p className="px-8 text-[14px] text-red-600">{errMsg}</p> : null}

      <div className="mb-4 flex flex-wrap items-center gap-2.5 px-8">
        <div className="relative max-w-[300px] flex-1">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            className="box-border w-full rounded-lg border border-[#E5E7EB] bg-white py-2 pl-9 pr-3 font-sans text-[13px] outline-none focus:border-blue-600"
            placeholder="Search clients…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", "All"],
              ["red", "High Risk"],
              ["amber", "Monitor"],
              ["green", "Healthy"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`cursor-pointer rounded-[7px] border px-3.5 py-1.5 font-sans text-[12px] font-semibold ${
                filter === k
                  ? "border-[#0D1B3E] bg-[#0D1B3E] text-white"
                  : "border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          className="cursor-pointer rounded-[7px] border border-[#E5E7EB] bg-white px-3 py-1.5 font-sans text-[13px] text-[#374151] outline-none"
        >
          <option value="risk">Risk</option>
          <option value="aum">AUM</option>
          <option value="contact">Last contact</option>
        </select>
        <div className="ml-auto flex gap-1">
          {(["cards", "table"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`cursor-pointer rounded-[7px] border px-3 py-1.5 font-sans text-[12px] font-semibold capitalize ${
                view === v
                  ? "border-[#0D1B3E] bg-[#0D1B3E] text-white"
                  : "border-[#E5E7EB] bg-white text-[#6B7280] hover:bg-[#F9FAFB]"
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      {view === "cards" ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(380px,1fr))] gap-4 px-8">
          {filtered.map((c) => {
            const colors = avatarColors(c.risk);
            const isHi = highlightId === c.id;
            return (
              <div
                key={c.id}
                data-client-highlight={c.id}
                className={`flex cursor-pointer flex-col gap-2 rounded-[14px] border bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-shadow hover:shadow-md ${
                  isHi ? "border-blue-500 ring-2 ring-blue-500/30" : "border-transparent"
                }`}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setDraftRow(c);
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[13px] font-extrabold"
                      style={{ background: colors.bg, color: colors.fg }}
                    >
                      {c.initials}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[15px] font-bold text-[#0F1B3D]">{c.name}</div>
                      <div className="truncate text-[11px] text-[#9CA3AF]">{c.company}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                    <ContactBadge status={c.contactStatus} />
                    <BookBadge risk={c.risk} />
                  </div>
                </div>
                <div className="text-[12px] leading-snug text-[#6B7280]">
                  <span className="text-[#9CA3AF]">client</span> ·{" "}
                  <span className="text-[#9CA3AF]">priority {c.priorityLabel}</span> · every {c.cadenceDays}d ·{" "}
                  <span className="font-semibold text-blue-600">AUM {fmt(c.aum)}</span>
                </div>
                <div className="text-[12px] text-[#6B7280]">
                  Last contact:{" "}
                  {c.lastContactIso
                    ? c.lastContactIso
                    : c.lastContactDays != null
                      ? `${c.lastContactDays}d ago`
                      : "—"}
                </div>
                {c.lifeContext ? (
                  <div className="rounded-md bg-[#EFF6FF] px-2.5 py-2 text-[12px] leading-relaxed text-blue-800">
                    <span className="font-bold text-blue-700">Life context:</span> {c.lifeContext}
                  </div>
                ) : null}
                {c.notes ? <div className="text-[12px] italic leading-snug text-[#6B7280]">{c.notes}</div> : null}
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {c.openItems > 0 ? (
                    <span className="rounded-[5px] bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                      {c.openItems} open commitment{c.openItems > 1 ? "s" : ""}
                    </span>
                  ) : null}
                  {c.renewalDays != null && c.renewalDays > 0 ? (
                    <span className="rounded-[5px] bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-600">
                      Renewal in {c.renewalDays}d
                    </span>
                  ) : null}
                  <button
                    type="button"
                    className="ml-auto cursor-pointer rounded-[7px] border-none bg-[#F3F4F6] px-3 py-1.5 font-sans text-[12px] font-semibold text-[#374151] hover:bg-[#E5E7EB]"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDraftRow(c);
                    }}
                  >
                    Draft message
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mx-8 rounded-[14px] bg-white px-6 shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                {["Client", "AUM", "Score", "Status", "Contact", "Items", "Renewal", ""].map((h) => (
                  <th
                    key={h}
                    className="border-b border-[#F3F4F6] pb-3 pt-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-[#9CA3AF]"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const colors = avatarColors(c.risk);
                const isHi = highlightId === c.id;
                return (
                  <tr
                    key={c.id}
                    data-client-highlight={c.id}
                    className={`border-b border-[#F8F9FB] ${isHi ? "bg-blue-50/60" : ""}`}
                  >
                    <td className="py-3 align-middle">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold"
                          style={{ background: colors.bg, color: colors.fg }}
                        >
                          {c.initials}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-[14px] font-semibold text-[#111827]">{c.name}</div>
                          <div className="truncate text-[11px] text-[#9CA3AF]">{c.company}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 align-middle text-[13px] font-bold text-[#0F1B3D]">{fmt(c.aum)}</td>
                    <td className="py-3 align-middle">
                      <div className="flex items-center gap-1.5">
                        <div className="h-1.5 w-12 rounded bg-[#F3F4F6]">
                          <div
                            className="h-full rounded"
                            style={{
                              width: `${Math.min(100, c.healthScore)}%`,
                              background:
                                c.healthScore > 75 ? "#10B981" : c.healthScore > 45 ? "#F59E0B" : "#EF4444",
                            }}
                          />
                        </div>
                        <span className="text-[12px] font-bold text-[#374151]">{c.healthScore}</span>
                      </div>
                    </td>
                    <td className="py-3 align-middle">
                      <RiskBadge risk={c.risk} />
                    </td>
                    <td
                      className={`py-3 align-middle text-[13px] ${
                        (c.lastContactDays ?? 0) > 60
                          ? "font-bold text-red-500"
                          : (c.lastContactDays ?? 0) > 30
                            ? "font-medium text-amber-600"
                            : "text-[#6B7280]"
                      }`}
                    >
                      {c.lastContactDays != null ? `${c.lastContactDays}d ago` : "—"}
                    </td>
                    <td className="py-3 align-middle">
                      {c.openItems > 0 ? (
                        <span className="rounded-[5px] bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-700">
                          {c.openItems}
                        </span>
                      ) : (
                        <span className="text-[#D1D5DB]">—</span>
                      )}
                    </td>
                    <td className="py-3 align-middle">
                      {c.renewalDays != null && c.renewalDays > 0 ? (
                        <span className="rounded-[5px] bg-blue-50 px-1.5 py-0.5 text-[11px] font-bold text-blue-600">
                          {c.renewalDays}d
                        </span>
                      ) : (
                        <span className="text-[#D1D5DB]">—</span>
                      )}
                    </td>
                    <td className="py-3 align-middle">
                      <button
                        type="button"
                        className="cursor-pointer rounded-md border-none bg-[#F3F4F6] px-2.5 py-1 font-sans text-[11px] font-semibold text-[#374151] hover:bg-[#E5E7EB]"
                        onClick={() => setDraftRow(c)}
                      >
                        Draft
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length === 0 && !errMsg ? (
        <p className="px-8 pt-4 text-[14px] text-[#6B7280]">No clients match your filters.</p>
      ) : null}

      {draftRow ? (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/45 p-4"
          role="presentation"
          onClick={() => setDraftRow(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-[480px] overflow-auto rounded-[20px] bg-white p-8 shadow-2xl"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-[18px] font-bold text-[#0F1B3D]">Draft message</div>
                <div className="mt-1 text-[13px] text-[#6B7280]">
                  For {draftRow.name} · {fmt(draftRow.aum)}
                </div>
              </div>
              <button
                type="button"
                className="cursor-pointer border-none bg-transparent p-1 text-[#9CA3AF] hover:text-[#374151]"
                aria-label="Close"
                onClick={() => setDraftRow(null)}
              >
                ✕
              </button>
            </div>
            {!demo ? (
              <div className="mt-5">
                <button
                  type="button"
                  disabled={draftGenerating}
                  onClick={() => void handleGenerateDraft()}
                  className="cursor-pointer rounded-lg border-none bg-[#2563EB] px-4 py-2.5 font-sans text-[13px] font-bold text-white hover:bg-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {draftGenerating ? "Generating…" : "Generate draft"}
                </button>
                {draftError ? <p className="mt-2 text-[13px] text-red-600">{draftError}</p> : null}
              </div>
            ) : null}
            <label className="mt-4 mb-1.5 block text-[12px] font-bold uppercase tracking-wide text-[#9CA3AF]">
              Message
            </label>
            <textarea
              className="box-border min-h-[160px] w-full resize-y rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] p-4 font-sans text-[14px] leading-relaxed text-[#374151] outline-none focus:border-blue-500"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder={demo ? undefined : "Click Generate draft, or write your own."}
              readOnly={demo}
            />
            {!demo && interactions.length > 0 ? (
              <div className="mt-5">
                <div className="mb-2 text-[12px] font-bold uppercase tracking-wide text-[#9CA3AF]">Recent interactions</div>
                <ul className="m-0 max-h-[200px] list-none space-y-2 overflow-auto p-0">
                  {interactions.map((ix) => (
                    <li key={ix.id} className="rounded-lg border border-[#F3F4F6] bg-white px-3 py-2 text-[12px] text-[#374151]">
                      <span className="font-semibold text-[#6B7280]">
                        {new Date(ix.occurred_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                      </span>
                      {" · "}
                      {ix.summary}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                type="button"
                className="cursor-pointer rounded-lg border-none bg-[#0D1B3E] px-5 py-2.5 font-sans text-[13px] font-bold text-white hover:bg-[#152a5c]"
                onClick={() => {
                  void navigator.clipboard?.writeText(draftText);
                }}
              >
                Copy to clipboard
              </button>
              <button
                type="button"
                onClick={() => setDraftRow(null)}
                className="cursor-pointer rounded-lg border-none bg-[#F3F4F6] px-5 py-2.5 font-sans text-[13px] font-semibold text-[#374151]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {stubModal ? (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/45 p-4"
          onClick={() => {
            setStubModal(null);
            setAddError(null);
            setLogError(null);
          }}
          role="presentation"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
          >
            {stubModal === "add" && !demo ? (
              <>
                <div className="text-[16px] font-bold text-[#0F1B3D]">Add client</div>
                <label className="mt-4 mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#9CA3AF]">Name</label>
                <input
                  className="box-border w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[14px] outline-none focus:border-blue-500"
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  placeholder="Client name"
                />
                <label className="mt-3 mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#9CA3AF]">
                  Relationship
                </label>
                <select
                  className="box-border w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[14px] outline-none"
                  value={addRelationship}
                  onChange={(e) => setAddRelationship(e.target.value)}
                >
                  <option value="client">Client</option>
                  <option value="friend">Friend</option>
                  <option value="prospect">Prospect</option>
                </select>
                <label className="mt-3 mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#9CA3AF]">Notes (optional)</label>
                <textarea
                  className="box-border min-h-[80px] w-full resize-y rounded-lg border border-[#E5E7EB] px-3 py-2 text-[14px] outline-none focus:border-blue-500"
                  value={addNotes}
                  onChange={(e) => setAddNotes(e.target.value)}
                  placeholder="Context Cadence should remember"
                />
                {addError ? <p className="mt-2 text-[13px] text-red-600">{addError}</p> : null}
                <div className="mt-5 flex gap-2">
                  <button
                    type="button"
                    disabled={creatingPerson}
                    onClick={() => void submitAddPerson()}
                    className="cursor-pointer rounded-lg border-none bg-[#0D1B3E] px-4 py-2 font-sans text-[13px] font-semibold text-white disabled:opacity-50"
                  >
                    {creatingPerson ? "Saving…" : "Save"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStubModal(null)}
                    className="cursor-pointer rounded-lg border-none bg-[#F3F4F6] px-4 py-2 font-sans text-[13px] font-semibold text-[#374151]"
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : stubModal === "log" && !demo ? (
              <>
                <div className="text-[16px] font-bold text-[#0F1B3D]">Log note</div>
                <label className="mt-4 mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#9CA3AF]">Client</label>
                <select
                  className="box-border w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[14px] outline-none"
                  value={logPersonId}
                  onChange={(e) => setLogPersonId(e.target.value)}
                >
                  <option value="">Select person</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <label className="mt-3 mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#9CA3AF]">Summary</label>
                <textarea
                  className="box-border min-h-[100px] w-full resize-y rounded-lg border border-[#E5E7EB] px-3 py-2 text-[14px] outline-none focus:border-blue-500"
                  value={logSummary}
                  onChange={(e) => setLogSummary(e.target.value)}
                  placeholder="What happened on the call or meeting?"
                />
                {logError ? <p className="mt-2 text-[13px] text-red-600">{logError}</p> : null}
                <div className="mt-5 flex gap-2">
                  <button
                    type="button"
                    disabled={logging}
                    onClick={() => void submitLogNote()}
                    className="cursor-pointer rounded-lg border-none bg-[#0D1B3E] px-4 py-2 font-sans text-[13px] font-semibold text-white disabled:opacity-50"
                  >
                    {logging ? "Saving…" : "Save note"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStubModal(null)}
                    className="cursor-pointer rounded-lg border-none bg-[#F3F4F6] px-4 py-2 font-sans text-[13px] font-semibold text-[#374151]"
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="text-[16px] font-bold text-[#0F1B3D]">
                  {stubModal === "log" && "Log note"}
                  {stubModal === "import" && "Import CSV"}
                  {stubModal === "add" && "Add client"}
                </div>
                <p className="mt-3 text-[14px] leading-relaxed text-[#6B7280]">
                  {stubModal === "import"
                    ? "CSV import is not wired to the API yet."
                    : "In demo mode, add client and log note use mock data only. Turn off NEXT_PUBLIC_DEMO_MODE and sign in to use live APIs."}
                </p>
                <button
                  type="button"
                  onClick={() => setStubModal(null)}
                  className="mt-5 cursor-pointer rounded-lg bg-[#0D1B3E] px-4 py-2 font-sans text-[13px] font-semibold text-white"
                >
                  OK
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

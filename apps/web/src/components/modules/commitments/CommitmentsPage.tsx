"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { TopBar } from "@/components/modules/shell/TopBar";
import type { components } from "@/lib/api-types";
import { isDemoMode } from "@/lib/clientConfig";
import { CLIENTS, MORNING_BRIEF } from "@/lib/mockData";
import { Commitment } from "@/lib/types";
import {
  useCreateCommitmentMutation,
  useListCommitmentsQuery,
  usePatchCommitmentMutation,
  useTodayBriefQuery,
} from "@/store/api/cadenceApi";

type CommitmentOut = components["schemas"]["CommitmentOut"];

const fmt = (n: number) => (n >= 1000000 ? `$${(n / 1000000).toFixed(1)}M` : `$${(n / 1000).toFixed(0)}K`);

type UiRow = {
  id: string;
  title: string;
  clientId: string;
  clientName: string;
  clientInitials: string;
  clientRisk: "red" | "amber" | "green";
  clientAUM: number;
  due: number | null;
  status: "overdue" | "pending" | "completed";
};

function daysUntilDue(iso: string | null): number | null {
  if (!iso) return null;
  const d = new Date(`${iso}T12:00:00`);
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  return Math.round((d.getTime() - now.getTime()) / 86_400_000);
}

function openPastDue(iso: string | null): boolean {
  if (!iso) return false;
  const due = new Date(`${iso}T23:59:59`);
  return due.getTime() < Date.now();
}

function mapApiToUi(c: CommitmentOut): UiRow {
  const done = c.status === "done" || c.status === "completed";
  const overdue = !done && c.status === "open" && openPastDue(c.due_date ?? null);
  const dueDays = daysUntilDue(c.due_date ?? null);
  return {
    id: c.id,
    title: c.title,
    clientId: "",
    clientName: "General",
    clientInitials: "—",
    clientRisk: "green",
    clientAUM: 0,
    due: dueDays,
    status: done ? "completed" : overdue ? "overdue" : "pending",
  };
}

const initialCommitments: UiRow[] = CLIENTS.flatMap((c) =>
  c.commitments.map((cm: Commitment) => ({
    ...cm,
    id: `cm_${Math.random().toString(36).slice(2, 11)}`,
    clientId: c.id,
    clientName: c.name,
    clientInitials: c.initials,
    clientRisk: c.risk,
    clientAUM: c.aum,
    due: cm.due,
    status: cm.status === "done" ? ("completed" as const) : cm.status === "overdue" ? ("overdue" as const) : ("pending" as const),
  })),
);
initialCommitments.push({
  id: "cm_demo1",
  title: "Present business sale reinvestment strategy to Folake",
  clientId: "c1",
  clientName: "Folake Bello",
  clientInitials: "FB",
  clientRisk: "green",
  clientAUM: 3200000,
  due: 5,
  status: "pending",
});

export function CommitmentsPage() {
  const router = useRouter();
  const demo = isDemoMode();
  const [localDemo, setLocalDemo] = useState<UiRow[]>(initialCommitments);

  const { data: apiList = [], isLoading: apiLoading } = useListCommitmentsQuery(
    { statusFilter: "all" },
    { skip: demo },
  );
  const { data: todayBrief } = useTodayBriefQuery(undefined, { skip: demo });
  const [createCommitment, { isLoading: creating }] = useCreateCommitmentMutation();
  const [patchCommitment, { isLoading: patching }] = usePatchCommitmentMutation();

  const [newTitle, setNewTitle] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newClient, setNewClient] = useState("");
  const [saved, setSaved] = useState(false);
  const [filter, setFilter] = useState("all");
  const [apiError, setApiError] = useState<string | null>(null);

  const brief = MORNING_BRIEF;
  const briefDate = demo ? brief.date : todayBrief?.day ?? brief.date;

  const commitments = useMemo(() => {
    if (demo) return localDemo;
    return apiList.map(mapApiToUi);
  }, [demo, localDemo, apiList]);

  const overdue = commitments.filter((c) => c.status === "overdue");
  const pending = commitments.filter((c) => c.status === "pending");
  const done = commitments.filter((c) => c.status === "completed");

  const filtered = commitments.filter((c) => {
    if (filter === "overdue") return c.status === "overdue";
    if (filter === "pending") return c.status === "pending";
    if (filter === "done") return c.status === "completed";
    return true;
  });

  async function addCommitment() {
    if (!newTitle.trim()) return;
    setApiError(null);
    if (demo) {
      const client = CLIENTS.find((c) => c.id === newClient);
      const daysUntil = newDate ? Math.round((new Date(newDate).getTime() - Date.now()) / 86_400_000) : null;
      const newCm: UiRow = {
        id: "cm_" + Date.now(),
        title: newTitle,
        clientId: newClient || "",
        clientName: client?.name || "General",
        clientInitials: client?.initials || "—",
        clientRisk: client?.risk || "green",
        clientAUM: client?.aum || 0,
        due: daysUntil,
        status: daysUntil !== null && daysUntil < 0 ? "overdue" : "pending",
      };
      setLocalDemo((c) => [...c, newCm]);
      setNewTitle("");
      setNewDate("");
      setNewClient("");
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      return;
    }
    try {
      await createCommitment({
        title: newTitle.trim(),
        type: "personal",
        priority: "medium",
        due_date: newDate || null,
        notes: null,
      }).unwrap();
      setNewTitle("");
      setNewDate("");
      setNewClient("");
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setApiError("Could not create commitment.");
    }
  }

  async function markDone(id: string) {
    setApiError(null);
    if (demo) {
      setLocalDemo((cs) => cs.map((c) => (c.id === id ? { ...c, status: "completed" as const } : c)));
      return;
    }
    try {
      await patchCommitment({ id, body: { status: "done" } }).unwrap();
    } catch {
      setApiError("Could not update commitment.");
    }
  }

  const riskAumOverdue = demo
    ? 4_230_000
    : overdue.length > 0
      ? overdue.reduce((s, c) => s + c.clientAUM, 0)
      : 0;

  return (
    <div className="box-border min-h-full px-8 pb-10">
      <TopBar
        title="Commitments"
        subtitle={`${overdue.length} overdue · ${pending.length} pending · ${done.length} completed`}
      />

      <div className="mb-6 rounded-[14px] bg-[#0D1B3E] px-6 py-5">
        <div className="mb-3.5 flex items-center justify-between">
          <div>
            <div className="text-[14px] font-bold text-white">Today&apos;s brief</div>
            <div className="mt-0.5 text-[12px] text-white/60">{briefDate}</div>
          </div>
          <div className="text-[20px]">☀️</div>
        </div>
        <div className="flex flex-col gap-2">
          {!demo && todayBrief?.has_brief && todayBrief.body ? (
            <p className="m-0 whitespace-pre-wrap text-[13px] leading-relaxed text-white/85">{todayBrief.body}</p>
          ) : (
            [
              {
                label: "URGENT",
                color: "text-red-500",
                bg: "bg-red-500/10",
                text: `${brief.one_action.client} — ${brief.one_action.message.split(".")[0]}.`,
              },
              {
                label: "RADAR",
                color: "text-amber-500",
                bg: "bg-amber-500/10",
                text: `${brief.radar.client} — ${brief.radar.message.split(".")[0]}.`,
              },
              {
                label: "FLAG",
                color: "text-purple-400",
                bg: "bg-purple-500/10",
                text: `${brief.flag.client} — ${brief.flag.message.split(".")[0]}.`,
              },
            ].map((item) => (
              <div key={item.label} className="flex items-start gap-2.5">
                <span
                  className={`shrink-0 rounded-[4px] px-[6px] py-[2px] text-[10px] font-extrabold tracking-[0.5px] ${item.bg} ${item.color}`}
                >
                  {item.label}
                </span>
                <span className="text-[13px] text-white/80">{item.text}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {!demo && apiLoading ? (
        <p className="text-[14px] text-[#6B7280]">Loading commitments…</p>
      ) : null}
      {apiError ? <p className="mb-3 text-[14px] text-red-600">{apiError}</p> : null}

      <div className="flex gap-5">
        <div className="flex-[1.4]">
          <div className="mb-4 flex gap-2">
            {[
              { key: "all", label: "All", count: commitments.length, color: "text-gray-500", bg: "bg-gray-100", activeBg: "bg-gray-500" },
              { key: "overdue", label: "Overdue", count: overdue.length, color: "text-red-500", bg: "bg-red-50", activeBg: "bg-red-500" },
              { key: "pending", label: "Pending", count: pending.length, color: "text-amber-600", bg: "bg-amber-50", activeBg: "bg-amber-600" },
              { key: "done", label: "Done", count: done.length, color: "text-green-600", bg: "bg-green-50", activeBg: "bg-green-600" },
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={`flex cursor-pointer items-center gap-[6px] rounded-lg border-none px-[14px] py-[7px] text-[12px] font-bold transition-colors
                  ${filter === f.key ? `${f.activeBg} text-white` : `${f.bg} ${f.color}`}`}
              >
                {f.label} <span className="opacity-80">{f.count}</span>
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-[14px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
            {filtered.length === 0 && (
              <div className="px-6 py-8 text-center text-[14px] text-gray-400">No commitments in this category.</div>
            )}
            {filtered.map((cm) => (
              <div
                key={cm.id}
                className={`flex items-center justify-between gap-3 border-b border-gray-50 p-[16px_20px] last:border-0 ${cm.status === "completed" ? "opacity-55" : ""}`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <div
                    className={`flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[9px] text-[11px] font-extrabold
                      ${
                        cm.clientRisk === "red"
                          ? "bg-red-50 text-red-500"
                          : cm.clientRisk === "amber"
                            ? "bg-amber-50 text-amber-600"
                            : "bg-green-50 text-green-600"
                      }`}
                  >
                    {cm.clientInitials}
                  </div>
                  <div className="flex-1">
                    <div
                      className={`text-[14px] font-semibold ${
                        cm.status === "completed" ? "text-gray-400 line-through" : "text-gray-900"
                      }`}
                    >
                      {cm.title}
                    </div>
                    <button
                      type="button"
                      className="mt-0.5 cursor-pointer border-none bg-transparent p-0 text-left text-[12px] font-medium text-blue-600"
                      onClick={() =>
                        cm.clientId
                          ? router.push(`/people?c=${encodeURIComponent(cm.clientId)}`)
                          : router.push("/people")
                      }
                    >
                      {cm.clientName}
                      {cm.clientAUM > 0 ? ` · ${fmt(cm.clientAUM)}` : ""}
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  {cm.status !== "completed" && cm.due !== null && (
                    <span
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                        cm.status === "overdue" ? "bg-red-50 text-red-500" : "bg-amber-50 text-amber-600"
                      }`}
                    >
                      {cm.status === "overdue" ? `${Math.abs(cm.due)}d overdue` : `Due in ${cm.due}d`}
                    </span>
                  )}
                  {cm.status === "completed" && (
                    <span className="rounded-md bg-green-50 px-2.5 py-1 text-[11px] font-bold text-green-600">Done</span>
                  )}
                  {cm.status !== "completed" && (
                    <button
                      type="button"
                      disabled={patching}
                      onClick={() => void markDone(cm.id)}
                      className="cursor-pointer rounded-md border-none bg-gray-100 px-3 py-1.5 text-[12px] font-semibold text-gray-700 hover:bg-gray-200 disabled:opacity-50"
                    >
                      Mark done
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex-[0.7]">
          <div className="rounded-[14px] bg-white p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
            <div className="mb-[18px] text-[15px] font-bold text-[#0F1B3D]">Add commitment</div>

            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">
              What did you commit to?
            </label>
            <input
              className="mb-3.5 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 font-sans text-[13px] text-gray-900 outline-none focus:border-blue-500"
              placeholder="e.g. Send infrastructure bond analysis"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void addCommitment()}
            />

            {demo ? (
              <>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">
                  Client (optional)
                </label>
                <select
                  className="mb-3.5 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 font-sans text-[13px] text-gray-900 outline-none focus:border-blue-500"
                  value={newClient}
                  onChange={(e) => setNewClient(e.target.value)}
                >
                  <option value="">Select client</option>
                  {CLIENTS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <p className="mb-3.5 text-[12px] leading-snug text-[#6B7280]">
                Client linking on create will follow when the BFF accepts a person reference on commitments.
              </p>
            )}

            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">Due date (optional)</label>
            <input
              type="date"
              className="mb-3.5 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 font-sans text-[13px] text-gray-900 outline-none focus:border-blue-500"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
            />

            <button
              type="button"
              disabled={creating}
              className={`w-full cursor-pointer rounded-lg border-none px-3 py-2.5 font-sans text-[14px] font-semibold text-white transition-colors disabled:opacity-50
                ${saved ? "bg-green-500" : "bg-[#0D1B3E] hover:bg-black"}`}
              onClick={() => void addCommitment()}
            >
              {saved ? "✓ Saved" : creating ? "Saving…" : "Add commitment"}
            </button>
          </div>

          {overdue.length > 0 && (
            <div className="mt-4 rounded-[14px] border border-amber-200 bg-amber-50 p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
              <div className="mb-2 text-[13px] font-bold text-amber-800">Revenue at risk</div>
              <div className="text-[13px] leading-relaxed text-amber-900">
                {demo ? (
                  <>
                    <b className="text-red-500">$4.23M</b> in overdue commitments across {overdue.length} clients.
                    <br />
                    Fulfil these this week to protect <b>~$38K</b> in annual fees.
                  </>
                ) : (
                  <>
                    <b className="text-red-500">{fmt(riskAumOverdue || 0)}</b> AUM on clients with overdue-style
                    commitments ({overdue.length} items). Tie people to commitments in the API to refine this view.
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

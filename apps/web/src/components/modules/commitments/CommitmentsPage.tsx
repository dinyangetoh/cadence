"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TopBar } from "@/components/modules/shell/TopBar";
import { CLIENTS, MORNING_BRIEF } from "@/lib/mockData";
import { Commitment } from "@/lib/types";

// Flatten all commitments
const initialCommitments = CLIENTS.flatMap((c) =>
  c.commitments.map((cm) => ({
    ...cm,
    id: `cm_${Math.random().toString(36).substr(2, 9)}`,
    clientId: c.id,
    clientName: c.name,
    clientInitials: c.initials,
    clientRisk: c.risk,
    clientAUM: c.aum,
  }))
);

// Add a demo one as in mock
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
} as any);

const fmt = (n: number) => (n >= 1000000 ? `$${(n / 1000000).toFixed(1)}M` : `$${(n / 1000).toFixed(0)}K`);

export function CommitmentsPage() {
  const router = useRouter();

  // TODO: RTK Query - useListCommitmentsQuery() & useTodayBriefQuery()
  const [commitments, setCommitments] = useState<any[]>(initialCommitments);
  const [newTitle, setNewTitle] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newClient, setNewClient] = useState("");
  const [saved, setSaved] = useState(false);
  const [filter, setFilter] = useState("all");

  const brief = MORNING_BRIEF;

  // TODO: RTK Query - useCreateCommitmentMutation()
  const addCommitment = () => {
    if (!newTitle.trim()) return;
    const client = CLIENTS.find((c) => c.id === newClient);
    const daysUntil = newDate ? Math.round((new Date(newDate).getTime() - new Date().getTime()) / 86400000) : null;
    const newCm = {
      id: "cm_" + Date.now(),
      title: newTitle,
      clientId: newClient || null,
      clientName: client?.name || "General",
      clientInitials: client?.initials || "—",
      clientRisk: client?.risk || "green",
      clientAUM: client?.aum || 0,
      due: daysUntil,
      status: daysUntil !== null && daysUntil < 0 ? "overdue" : "pending",
    };
    setCommitments((c) => [...c, newCm]);
    setNewTitle("");
    setNewDate("");
    setNewClient("");
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  // TODO: RTK Query - useUpdateCommitmentMutation()
  const markDone = (id: string) => {
    setCommitments((cs) => cs.map((c) => (c.id === id ? { ...c, status: "completed" } : c)));
  };

  const overdue = commitments.filter((c) => c.status === "overdue");
  const pending = commitments.filter((c) => c.status === "pending");
  const done = commitments.filter((c) => c.status === "completed");

  const filtered = commitments.filter((c) => {
    if (filter === "overdue") return c.status === "overdue";
    if (filter === "pending") return c.status === "pending";
    if (filter === "done") return c.status === "completed";
    return true;
  });

  return (
    <div className="box-border min-h-full px-8 pb-10">
      <TopBar
        title="Commitments"
        subtitle={`${overdue.length} overdue · ${pending.length} pending · ${done.length} completed`}
      />

      {/* Today's brief card */}
      <div className="mb-6 rounded-[14px] bg-[#0D1B3E] px-6 py-5">
        <div className="mb-3.5 flex items-center justify-between">
          <div>
            <div className="text-[14px] font-bold text-white">Today's brief</div>
            <div className="mt-0.5 text-[12px] text-white/60">{brief.date}</div>
          </div>
          <div className="text-[20px]">☀️</div>
        </div>
        <div className="flex flex-col gap-2">
          {[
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
          ))}
        </div>
      </div>

      <div className="flex gap-5">
        {/* Left — commitments list */}
        <div className="flex-[1.4]">
          {/* Summary chips */}
          <div className="mb-4 flex gap-2">
            {[
              { key: "all", label: "All", count: commitments.length, color: "text-gray-500", bg: "bg-gray-100", activeBg: "bg-gray-500" },
              { key: "overdue", label: "Overdue", count: overdue.length, color: "text-red-500", bg: "bg-red-50", activeBg: "bg-red-500" },
              { key: "pending", label: "Pending", count: pending.length, color: "text-amber-600", bg: "bg-amber-50", activeBg: "bg-amber-600" },
              { key: "done", label: "Done", count: done.length, color: "text-green-600", bg: "bg-green-50", activeBg: "bg-green-600" },
            ].map((f) => (
              <button
                key={f.key}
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
                className={`flex items-center justify-between border-b border-gray-50 p-[16px_20px] gap-3 last:border-0 ${cm.status === "completed" ? "opacity-55" : ""}`}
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
                      className="mt-0.5 cursor-pointer border-none bg-transparent p-0 text-[12px] font-medium text-blue-600"
                      onClick={() => router.push(`/people/${cm.clientId}`)}
                    >
                      {cm.clientName} {cm.clientAUM > 0 && `· ${fmt(cm.clientAUM)}`}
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
                      onClick={() => markDone(cm.id)}
                      className="cursor-pointer rounded-md border-none bg-gray-100 px-3 py-1.5 text-[12px] font-semibold text-gray-700 hover:bg-gray-200"
                    >
                      Mark done
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right — add form */}
        <div className="flex-[0.7]">
          <div className="rounded-[14px] bg-white p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
            <div className="mb-[18px] text-[15px] font-bold text-[#0F1B3D]">Add commitment</div>
            
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">What did you commit to?</label>
            <input
              className="mb-3.5 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 outline-none font-sans text-[13px] text-gray-900 focus:border-blue-500"
              placeholder="e.g. Send infrastructure bond analysis"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addCommitment()}
            />
            
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">Client (optional)</label>
            <select
              className="mb-3.5 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 outline-none font-sans text-[13px] text-gray-900 focus:border-blue-500"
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
            
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.4px] text-gray-400">Due date (optional)</label>
            <input
              type="date"
              className="mb-3.5 box-border block w-full rounded-lg border-1.5 border-gray-200 bg-white px-3.5 py-2.5 outline-none font-sans text-[13px] text-gray-900 focus:border-blue-500"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
            />
            
            <button
              className={`w-full cursor-pointer rounded-lg border-none px-3 py-2.5 font-sans text-[14px] font-semibold text-white transition-colors
                ${saved ? "bg-green-500" : "bg-[#0D1B3E] hover:bg-black"}`}
              onClick={addCommitment}
            >
              {saved ? "✓ Saved" : "Add commitment"}
            </button>
          </div>

          {overdue.length > 0 && (
            <div className="mt-4 rounded-[14px] border border-amber-200 bg-amber-50 p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
              <div className="mb-2 text-[13px] font-bold text-amber-800">Revenue at risk</div>
              <div className="text-[13px] leading-relaxed text-amber-900">
                <b className="text-red-500">$4.23M</b> in overdue commitments across {overdue.length} clients.<br />
                Fulfil these this week to protect <b>~$38K</b> in annual fees.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

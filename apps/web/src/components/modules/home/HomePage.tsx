"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useMemo } from "react";

import { TopBar } from "@/components/modules/shell/TopBar";
import { StatCard } from "@/components/ui/StatCard";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { DonutChart } from "@/components/ui/DonutChart";
import { AumTrend } from "@/components/ui/AumTrend";

import type { components } from "@/lib/api-types";
import { isDemoMode } from "@/lib/clientConfig";
import { mapPersonOutToClient } from "@/lib/mapPersonToClient";
import { CLIENTS, MORNING_BRIEF, ADVISOR } from "@/lib/mockData";
import { BriefItem } from "@/lib/types";
import { useListCommitmentsQuery, useListPeopleQuery, useTodayBriefQuery } from "@/store/api/cadenceApi";

type CommitmentOut = components["schemas"]["CommitmentOut"];

const fmt = (n: number) => (n >= 1000000 ? `$${(n / 1000000).toFixed(1)}M` : `$${(n / 1000).toFixed(0)}K`);

function openCommitmentPastDue(c: CommitmentOut): boolean {
  if (c.status !== "open") return false;
  if (!c.due_date) return false;
  const due = new Date(`${c.due_date}T23:59:59`);
  return due.getTime() < Date.now();
}

export function HomePage() {
  const router = useRouter();
  const { data: session } = useSession();
  const demo = isDemoMode();

  const { data: people = [], isLoading: peopleLoading, isSuccess: peopleOk } = useListPeopleQuery(undefined, {
    skip: demo,
  });
  const { data: apiCommitments = [] } = useListCommitmentsQuery({}, { skip: demo });
  const { data: todayBrief } = useTodayBriefQuery(undefined, { skip: demo });

  const advisor = ADVISOR;

  const clients = useMemo(() => {
    if (demo) return CLIENTS;
    if (peopleLoading || !peopleOk) return CLIENTS;
    if (people.length === 0) return [];
    return people.map(mapPersonOutToClient);
  }, [demo, people, peopleLoading, peopleOk]);

  const brief = MORNING_BRIEF;
  const briefDate = !demo && todayBrief?.day ? todayBrief.day : brief.date;
  const apiBriefBody = !demo && todayBrief?.has_brief && todayBrief.body ? todayBrief.body : null;

  const openCommitmentsCount = demo
    ? clients.reduce((s, c) => s + c.openItems, 0)
    : apiCommitments.filter((c) => c.status === "open").length;

  const overdueCount = demo
    ? clients.reduce((s, c) => s + c.commitments.filter((cm) => cm.status === "overdue").length, 0)
    : apiCommitments.filter(openCommitmentPastDue).length;

  const greetingName =
    session?.user?.name?.split(" ")[0] ??
    session?.user?.email?.split("@")[0] ??
    advisor.name.split(" ")[0] ??
    "there";

  const totalAumDisplay = useMemo(() => {
    if (demo) return advisor.aum_total;
    if (peopleLoading || !peopleOk) return advisor.aum_total;
    return people.reduce((s, p) => s + (p.aum_usd != null && String(p.aum_usd) !== "" ? Number(p.aum_usd) : 0), 0);
  }, [demo, people, peopleLoading, peopleOk, advisor.aum_total]);

  const clientCountDisplay = demo ? advisor.clients_total : peopleOk ? people.length : advisor.clients_total;

  const redClients = clients.filter((c) => c.risk === "red");
  const riskAUM = redClients.reduce((s, c) => s + c.aum, 0);
  const annualRisk = Math.round(riskAUM * 0.009);

  const topClients = [...clients]
    .sort((a, b) => {
      const riskOrder = { red: 0, amber: 1, green: 2 };
      return riskOrder[a.risk] - riskOrder[b.risk] || b.aum - a.aum;
    })
    .slice(0, 6);

  const handleClientClick = (id: string) => {
    router.push(`/people?c=${encodeURIComponent(id)}`);
  };

  return (
    <div className="box-border min-h-full px-8 pb-10">
      <TopBar
        title={`Good morning, ${greetingName}.`}
        subtitle={briefDate}
        actions={
          <button className="flex cursor-pointer items-center gap-[7px] rounded-lg border-none bg-[#0D1B3E] px-4 py-[9px] font-sans text-[13px] font-semibold text-white">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="23" />
              <line x1="8" y1="23" x2="16" y2="23" />
            </svg>
            Log voice note
          </button>
        }
      />

      {/* Row 1: Stat Cards */}
      <div className="mb-5 grid grid-cols-4 gap-4">
        <StatCard
          label="Total AUM"
          value={fmt(totalAumDisplay)}
          sub={`Across ${clientCountDisplay} clients`}
          icon={
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="1" x2="12" y2="23" />
              <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </svg>
          }
        />
        <StatCard
          label="Revenue at Risk"
          value={fmt(riskAUM)}
          sub={`~$${(annualRisk / 1000).toFixed(0)}K annual fees at risk`}
          accent="#EF4444"
          icon={
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          }
        />
        <StatCard
          label="Open Commitments"
          value={openCommitmentsCount}
          sub={`${overdueCount} overdue`}
          accent="#D97706"
          icon={
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 11 12 14 22 4" />
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
            </svg>
          }
        />
        <StatCard
          label="High Risk Clients"
          value={redClients.length}
          sub={`${clients.filter((c) => c.risk === "amber").length} need monitoring`}
          accent="#7C3AED"
          icon={
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          }
        />
      </div>

      {/* Row 2: Brief + Charts */}
      <div className="mb-5 flex gap-4">
        {/* Morning Brief */}
        <div className="flex-[1.3] rounded-[14px] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <div className="text-[15px] font-bold tracking-[-0.2px] text-[#0F1B3D]">Today&apos;s Brief</div>
              <div className="mt-0.5 text-[12px] text-[#9CA3AF]">
                {apiBriefBody ? "From your daily brief" : "3 items requiring your attention"}
              </div>
            </div>
            <button
              className="cursor-pointer border-none bg-transparent font-sans text-[12px] font-semibold text-[#2563EB]"
              onClick={() => router.push("/brief")}
            >
              View full brief &rarr;
            </button>
          </div>
          <div className="flex flex-col">
            {apiBriefBody ? (
              <p className="m-0 whitespace-pre-wrap py-2 text-[13px] leading-relaxed text-[#374151]">{apiBriefBody}</p>
            ) : (
              <>
                <BriefItemRow type="one_action" item={brief.one_action} onClick={handleClientClick} />
                <BriefItemRow type="radar" item={brief.radar} onClick={handleClientClick} />
                <BriefItemRow type="flag" item={brief.flag} onClick={handleClientClick} />
              </>
            )}
          </div>
        </div>

        {/* Risk Distribution */}
        <div className="flex-[0.8] rounded-[14px] bg-white p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <div className="text-[15px] font-bold tracking-[-0.2px] text-[#0F1B3D]">Book Health</div>
              <div className="mt-0.5 text-[12px] text-[#9CA3AF]">Risk distribution by client count</div>
            </div>
          </div>
          <DonutChart clients={clients} />
          <div className="mt-5 flex flex-col gap-2 border-t border-[#F3F4F6] pt-4">
            <div className="flex justify-between text-[13px]">
              <span className="font-semibold text-red-500">High Risk</span>
              <span className="font-bold">
                {fmt(clients.filter((c) => c.risk === "red").reduce((s, c) => s + c.aum, 0))}
              </span>
            </div>
            <div className="flex justify-between text-[13px]">
              <span className="font-semibold text-amber-600">Monitor</span>
              <span className="font-bold">
                {fmt(clients.filter((c) => c.risk === "amber").reduce((s, c) => s + c.aum, 0))}
              </span>
            </div>
            <div className="flex justify-between text-[13px]">
              <span className="font-semibold text-green-500">Healthy</span>
              <span className="font-bold">
                {fmt(clients.filter((c) => c.risk === "green").reduce((s, c) => s + c.aum, 0))}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: AUM Trend + Priority Clients */}
      <div className="flex gap-4">
        {/* AUM Growth */}
        <div className="flex-1 rounded-[14px] bg-white p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <div className="text-[15px] font-bold tracking-[-0.2px] text-[#0F1B3D]">AUM Growth</div>
              <div className="mt-0.5 text-[12px] text-[#9CA3AF]">Oct 2025 &ndash; Apr 2026</div>
            </div>
            <div className="text-xl font-bold text-green-500">&uarr; 30.3%</div>
          </div>
          <AumTrend />
        </div>

        {/* Priority Clients */}
        <div className="flex-[1.4] rounded-[14px] bg-white p-[22px_24px] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <div className="text-[15px] font-bold tracking-[-0.2px] text-[#0F1B3D]">Priority Clients</div>
              <div className="mt-0.5 text-[12px] text-[#9CA3AF]">Sorted by revenue risk</div>
            </div>
            <button
              className="cursor-pointer border-none bg-transparent font-sans text-[12px] font-semibold text-[#2563EB]"
              onClick={() => router.push("/people")}
            >
              View all &rarr;
            </button>
          </div>
          <table className="w-full border-collapse">
            <thead>
              <tr>
                {["Client", "AUM", "Status", "Last Contact", ""].map((h) => (
                  <th
                    key={h}
                    className="border-b border-[#F3F4F6] pb-2.5 text-left text-[11px] font-bold uppercase tracking-[0.5px] text-[#9CA3AF]"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {topClients.map((c) => (
                <tr
                  key={c.id}
                  className="cursor-pointer border-b border-[#F8F9FB] hover:bg-gray-50"
                  onClick={() => handleClientClick(c.id)}
                >
                  <td className="py-[13px] align-middle text-[13px] text-[#374151]">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`flex h-[30px] w-[30px] items-center justify-center rounded-lg text-[11px] font-bold
                          ${
                            c.risk === "red"
                              ? "bg-red-50 text-red-500"
                              : c.risk === "amber"
                                ? "bg-amber-50 text-amber-600"
                                : "bg-green-50 text-green-600"
                          }`}
                      >
                        {c.initials}
                      </div>
                      <span className="text-[14px] font-semibold text-[#111827]">{c.name}</span>
                    </div>
                  </td>
                  <td className="py-[13px] align-middle text-[13px] font-bold text-[#0F1B3D]">
                    {fmt(c.aum)}
                  </td>
                  <td className="py-[13px] align-middle text-[13px]">
                    <RiskBadge risk={c.risk} />
                  </td>
                  <td
                    className={`py-[13px] align-middle text-[13px] ${
                      c.lastContact > 60 ? "font-medium text-red-500" : "text-[#6B7280]"
                    }`}
                  >
                    {c.lastContact}d ago
                  </td>
                  <td className="py-[13px] align-middle text-[13px]">
                    {c.openItems > 0 && (
                      <span className="rounded-[5px] bg-[#FEF3C7] px-[7px] py-[2px] text-[11px] font-bold text-[#D97706]">
                        {c.openItems} open
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function BriefItemRow({
  type,
  item,
  onClick,
}: {
  type: "one_action" | "radar" | "flag";
  item: BriefItem;
  onClick: (id: string) => void;
}) {
  const labels = { one_action: "URGENT", radar: "RADAR", flag: "FLAG" };
  const typeStyles = {
    one_action: "bg-red-50 text-red-500",
    radar: "bg-amber-50 text-amber-600",
    flag: "bg-purple-50 text-purple-600",
  };

  return (
    <div className="border-b border-[#F3F4F6] py-4 last:border-0">
      <div className="mb-2 flex items-center gap-2">
        <span
          className={`rounded-[5px] px-[7px] py-[3px] text-[10px] font-extrabold tracking-[0.8px] ${typeStyles[type]}`}
        >
          {labels[type]}
        </span>
        <button
          className="cursor-pointer border-none bg-transparent p-0 font-sans text-[13px] font-semibold text-[#2563EB] hover:underline"
          onClick={() => onClick(item.clientId)}
        >
          {item.client} &middot; {item.aum}
        </button>
      </div>
      <p className="m-0 leading-relaxed text-[#374151] text-[13px]">{item.message}</p>
    </div>
  );
}

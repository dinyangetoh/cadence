"use client";

import { useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";

import { TopBar } from "@/components/modules/shell/TopBar";
import { isDemoMode } from "@/lib/clientConfig";
import { ADVISOR, MORNING_BRIEF } from "@/lib/mockData";
import type { BriefItem } from "@/lib/types";
import { useListPeopleQuery, useTodayBriefQuery } from "@/store/api/cadenceApi";

const sections: { key: "one_action" | "radar" | "flag"; type: string; color: string; bg: string }[] = [
  { key: "one_action", type: "URGENT ACTION", color: "#EF4444", bg: "#FEF2F2" },
  { key: "radar", type: "ON YOUR RADAR", color: "#D97706", bg: "#FFFBEB" },
  { key: "flag", type: "FLAG", color: "#7C3AED", bg: "#F5F3FF" },
];

export function MorningBriefPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const demo = isDemoMode();
  const brief = MORNING_BRIEF;

  const { data: todayBrief } = useTodayBriefQuery(undefined, { skip: demo });
  const { data: people = [] } = useListPeopleQuery(undefined, { skip: demo });

  const firstName =
    session?.user?.name?.split(" ")[0] ??
    session?.user?.email?.split("@")[0] ??
    ADVISOR.name.split(" ")[0] ??
    "there";

  const subtitle = demo ? brief.date : todayBrief?.day ?? brief.date;

  const summaryLine = useMemo(() => {
    if (demo) {
      return (
        <>
          <b className="text-red-500">$4.2M</b> high-risk AUM across 4 clients ·{" "}
          <b className="text-amber-600">$5.2M</b> amber AUM requires monitoring · Estimated{" "}
          <b className="text-red-500">$37K</b> annual fees at risk · 3 calls this week could recover{" "}
          <b className="text-green-600">~$27K</b>
        </>
      );
    }
    const red = people.filter((p) => p.risk_level === "red").length;
    const amber = people.filter((p) => p.risk_level === "amber").length;
    const green = people.filter((p) => p.risk_level === "green").length;
    if (people.length === 0) return <>Add people in People to populate book health from live data.</>;
    return (
      <>
        <b className="text-red-500">{red}</b> high-risk · <b className="text-amber-600">{amber}</b> monitor ·{" "}
        <b className="text-green-600">{green}</b> healthy ({people.length} total)
      </>
    );
  }, [demo, people]);

  const goClient = (clientId: string) => {
    router.push(`/people?c=${encodeURIComponent(clientId)}`);
  };

  const apiBody = !demo && todayBrief?.has_brief && todayBrief.body;
  const showStructured = demo || !apiBody;
  const heroSub = demo
    ? "Your book needs attention in 3 places today."
    : apiBody
      ? "Today's AI-generated brief."
      : "No generated brief for this day yet — sample cards below.";

  return (
    <div className="box-border min-h-full bg-[#F0F2F7] pb-10">
      <TopBar title="Morning Brief" subtitle={subtitle} />

      <div className="px-8 pb-10">
        <div className="mb-6 flex items-center justify-between rounded-2xl bg-[#0D1B3E] px-8 py-7">
          <div>
            <div className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-white/50">{heroSub}</div>
            <div className="text-[22px] font-bold tracking-tight text-white">Good morning, {firstName}.</div>
          </div>
          <div className="text-[40px] text-white/30" aria-hidden>
            ☀️
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {apiBody ? (
            <div className="rounded-[14px] border border-[#E5E7EB] bg-white p-7 shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
              <div className="mb-2 text-[12px] font-bold uppercase tracking-wide text-[#6B7280]">Today&apos;s brief</div>
              <p className="m-0 max-w-[720px] whitespace-pre-wrap text-[15px] leading-relaxed text-[#374151]">
                {todayBrief!.body}
              </p>
              <Link
                href="/people"
                className="mt-4 inline-block text-[13px] font-semibold text-blue-600 no-underline hover:underline"
              >
                View people →
              </Link>
            </div>
          ) : null}

          {showStructured ? (
            <>
              {sections.map((s) => {
                const data = brief[s.key] as BriefItem;
                return (
                  <div
                    key={s.key}
                    className="flex flex-col gap-4 rounded-[14px] bg-white p-7 shadow-[0_1px_2px_rgba(0,0,0,0.06)] sm:flex-row sm:items-start sm:justify-between"
                    style={{ borderLeftWidth: 4, borderLeftColor: s.color, borderLeftStyle: "solid" }}
                  >
                    <div className="min-w-0 flex-1">
                      <span
                        className="inline-block rounded-[5px] px-2 py-0.5 text-[10px] font-extrabold tracking-wide"
                        style={{ background: s.bg, color: s.color }}
                      >
                        {s.type}
                      </span>
                      <div className="mb-2 mt-2.5 text-[16px] font-bold text-[#0F1B3D]">
                        {data.client} · <span className="text-blue-600">{data.aum}</span>
                      </div>
                      <p className="m-0 max-w-[620px] text-[15px] leading-relaxed text-[#374151]">{data.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => goClient(data.clientId)}
                      className="shrink-0 cursor-pointer self-start rounded-lg border-none bg-blue-600 px-[18px] py-2 font-sans text-[13px] font-semibold text-white hover:bg-blue-700 sm:self-center"
                    >
                      View client →
                    </button>
                  </div>
                );
              })}
            </>
          ) : null}
        </div>

        <div className="mt-6 rounded-xl border border-[#E5E7EB] bg-[#F8F9FB] px-6 py-5">
          <div className="mb-1 text-[13px] font-bold text-[#374151]">Revenue at risk summary</div>
          <div className="text-[13px] leading-relaxed text-[#6B7280]">{summaryLine}</div>
        </div>
      </div>
    </div>
  );
}

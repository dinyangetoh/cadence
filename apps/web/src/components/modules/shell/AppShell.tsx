"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import type { ReactNode } from "react";
import { useCallback, useMemo } from "react";
import { useDispatch } from "react-redux";

import { isDemoMode } from "@/lib/clientConfig";
import type { components } from "@/lib/api-types";
import { ADVISOR, CLIENTS } from "@/lib/mockData";
import {
  cadenceApi,
  useListCommitmentsQuery,
  useListPeopleQuery,
  useLogoutMutation,
  useTodayBriefQuery,
} from "@/store/api/cadenceApi";

type CommitmentOut = components["schemas"]["CommitmentOut"];

function openCommitmentPastDue(c: CommitmentOut): boolean {
  if (c.status !== "open") return false;
  if (!c.due_date) return false;
  const due = new Date(`${c.due_date}T23:59:59`);
  return due.getTime() < Date.now();
}

function sidebarInitials(label: string): string {
  const t = label.trim();
  if (!t) return "?";
  const parts = t.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
  return t.slice(0, 2).toUpperCase();
}

const NAV_ITEMS = [
  { id: "/", label: "Home", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
  )},
  { id: "/inbox", label: "Inbox", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
  )},
  { id: "/traces", label: "Traces", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18h18"/><path d="M7 16l4-4 4 4 6-7"/></svg>
  )},
  { id: "/people", label: "People", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
  )},
  { id: "/commitments", label: "Commitments", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
  )},
  { id: "/brief", label: "Morning Brief", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
  )},
  { id: "/integrations", label: "Integrations", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="5" r="2"/><circle cx="9" cy="19" r="2"/><circle cx="20" cy="12" r="2"/><path d="M9 7v5h11"/><path d="M9 17v-3"/></svg>
  )},
  { id: "/settings", label: "Settings", icon: () => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
  )},
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const dispatch = useDispatch();
  const { data: session } = useSession();
  const demo = isDemoMode();
  const [logoutNest] = useLogoutMutation();

  const handleSignOut = useCallback(async () => {
    try {
      await logoutNest().unwrap();
    } catch {
      /* still clear client session */
    }
    dispatch(cadenceApi.util.resetApiState());
    await signOut({ callbackUrl: "/login" });
  }, [dispatch, logoutNest]);

  const { data: apiCommitments = [] } = useListCommitmentsQuery({}, { skip: demo });
  const { data: todayBrief } = useTodayBriefQuery(undefined, { skip: demo });
  const { data: people = [] } = useListPeopleQuery(undefined, { skip: demo });

  const advisor = ADVISOR;
  const chipName = demo
    ? advisor.name
    : session?.user?.name?.trim() || session?.user?.email?.split("@")[0] || advisor.name;
  const chipFirm = demo ? advisor.firm : people.length ? `${people.length} people · live` : "Cadence";
  const userInitials = demo ? advisor.initials : sidebarInitials(chipName);

  const overdueCount = useMemo(() => {
    if (demo) {
      return CLIENTS.reduce((s, c) => s + c.commitments.filter((cm) => cm.status === "overdue").length, 0);
    }
    return apiCommitments.filter(openCommitmentPastDue).length;
  }, [demo, apiCommitments]);

  const briefBadgeCount = demo ? 3 : todayBrief?.has_brief ? 1 : 0;

  return (
    <div className="flex h-screen overflow-hidden bg-[#F0F2F7] font-sans">
      <aside className="flex w-[232px] shrink-0 flex-col justify-between bg-[#0D1B3E]">
        <div className="px-[14px] pt-6">
          <div className="mb-8 flex items-center gap-2.5 pl-2">
            <div className="flex h-[30px] w-[30px] items-center justify-center rounded-lg bg-blue-600 text-[15px] font-extrabold text-white">
              C
            </div>
            <span className="text-[17px] font-bold tracking-[-0.3px] text-white">Cadence</span>
          </div>
          <nav className="flex flex-col gap-px">
            {NAV_ITEMS.map((item) => {
              const isActive = pathname === item.id;
              const badge =
                item.id === "/brief" ? briefBadgeCount : item.id === "/commitments" ? overdueCount : null;
              return (
                <Link
                  key={item.id}
                  href={item.id}
                  className={`group relative flex w-full items-center gap-2.5 rounded-lg px-3 py-[9px] text-left text-[13px] font-medium transition-all duration-150
                    ${isActive ? "bg-blue-600/20 text-white" : "text-white/50 hover:bg-white/5 hover:text-white"}`}
                >
                  <span className={`shrink-0 ${isActive ? "opacity-100" : "opacity-60 group-hover:opacity-80"}`}>
                    <item.icon />
                  </span>
                  <span className="flex-1">{item.label}</span>
                  {badge !== null && badge > 0 && (
                    <span className="rounded-full bg-red-500 px-1.5 py-[1px] text-[10px] font-bold text-white">
                      {badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-[14px]">
          <div className="mb-2.5 flex items-center gap-2 rounded-lg bg-green-500/10 px-3 py-[7px]">
            <div className="h-1.5 w-1.5 rounded-full bg-green-500" />
            <span className="text-[11px] font-semibold text-green-500">Telegram connected</span>
          </div>
          <div className="flex items-center gap-[9px] rounded-lg bg-white/5 px-2.5 py-[9px]">
            <div className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
              {userInitials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] font-semibold text-white">{chipName}</div>
              <div className="truncate text-[11px] text-white/40">{chipFirm}</div>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="cursor-pointer border-none bg-transparent p-1 text-white/30 hover:text-white/60"
              title="Sign out"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-auto">{children}</main>
    </div>
  );
}

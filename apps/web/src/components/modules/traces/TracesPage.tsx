"use client";

import { useEffect, useMemo, useState } from "react";

import { TracePanel } from "@/components/modules/inbox/TracePanel";
import type { TimelineEntry, TraceFinalPayload } from "@/components/modules/inbox/traceTypes";
import { TopBar } from "@/components/modules/shell/TopBar";
import { isDemoMode } from "@/lib/clientConfig";
import type { TraceDetail, TraceListItem } from "@/lib/tracesContract";
import { useGetTraceQuery, useListTracesQuery } from "@/store/api/cadenceApi";

const DEMO_TRACE_ID = "f47ac10b-58cc-4372-a567-0e02b2c3d479";

const DEMO_TRACES: TraceListItem[] = [
  {
    id: DEMO_TRACE_ID,
    channel: "web",
    started_at: "2026-04-24T08:15:00.000Z",
    finished_at: "2026-04-24T08:15:42.000Z",
    status: "completed",
    correlation_id: "01HZXKV0DEMO0000000000000",
    label: "morning_brief",
  },
];

const DEMO_DETAIL: TraceDetail = {
  ...DEMO_TRACES[0]!,
  langsmith_run_id: "a1b2c3d4-e5f6-4789-a012-3456789abcde",
  langsmith_run_url: "https://smith.langchain.com",
  execution_plan: {
    primaryIntent: "morning_brief",
    reasoning:
      "The user requested the morning brief, which should include a summary of today's schedule, recent client interactions, and any outstanding commitments.",
    agentsRequired: ["memory", "intelligence", "companion"],
    sequence: ["memory", "intelligence", "companion"],
    contextNeeded: [
      "Today's date and any scheduled meetings or follow-ups.",
      "Recent interactions or updates with clients or prospects.",
      "Any open commitments or tasks due today.",
    ],
  },
  cost_usd: 0.00471,
  quality_score: 0.85,
  judge_score: 0.92,
  judge_feedback: null,
  judge_payload: null,
  node_timeline: [
    { node: "guardrails_check", at: "2026-04-24T08:15:01.000Z" },
    { node: "concierge", at: "2026-04-24T08:15:02.000Z" },
    { node: "memory", at: "2026-04-24T08:15:05.000Z" },
    { node: "intelligence", at: "2026-04-24T08:15:12.000Z" },
    { node: "research_triage", at: "2026-04-24T08:15:18.000Z" },
    { node: "research_hitl", at: "2026-04-24T08:15:20.000Z" },
    { node: "companion", at: "2026-04-24T08:15:35.000Z" },
    { node: "quality", at: "2026-04-24T08:15:38.000Z" },
    { node: "judge", at: "2026-04-24T08:15:41.000Z" },
  ],
  thread_title: "Morning check-in",
};

function nodeTimelineToEntries(raw: unknown): TimelineEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: TimelineEntry[] = [];
  for (const item of raw) {
    if (item && typeof item === "object" && "node" in item) {
      const node = String((item as { node?: unknown }).node ?? "");
      const at = String((item as { at?: unknown }).at ?? "");
      if (node) out.push({ node, at });
    }
  }
  return out;
}

function traceDetailToFinalPayload(d: TraceDetail): TraceFinalPayload {
  const ep = d.execution_plan;
  return {
    cost_usd: d.cost_usd ?? undefined,
    quality_score: d.quality_score ?? undefined,
    langsmith_run_url: d.langsmith_run_url,
    execution_plan:
      ep && typeof ep === "object" ? (ep as TraceFinalPayload["execution_plan"]) : undefined,
  };
}

export function TracesPage() {
  const demo = isDemoMode();
  const { data: apiTraces = [], isLoading, isError } = useListTracesQuery(undefined, { skip: demo });
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const traces = demo ? DEMO_TRACES : apiTraces;

  useEffect(() => {
    if (selectedId !== null || traces.length === 0) return;
    setSelectedId(traces[0]!.id);
  }, [traces, selectedId]);

  const { data: apiDetail, isFetching: detailLoading } = useGetTraceQuery(selectedId!, {
    skip: demo || !selectedId,
  });

  const detail: TraceDetail | null = useMemo(() => {
    if (!selectedId) return null;
    if (demo) return selectedId === DEMO_TRACE_ID ? DEMO_DETAIL : null;
    return apiDetail ?? null;
  }, [demo, selectedId, apiDetail]);

  const timeline = useMemo(() => (detail ? nodeTimelineToEntries(detail.node_timeline) : []), [detail]);
  const finalPayload = useMemo(() => (detail ? traceDetailToFinalPayload(detail) : null), [detail]);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[#F0F2F7]">
      <TopBar title="Traces" subtitle="Past agent runs" />
      <div className="flex min-h-0 flex-1 gap-0">
        <aside className="flex w-[280px] shrink-0 flex-col border-r border-cadence-border bg-white">
          <div className="border-b border-cadence-border px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-cadence-muted">
            History
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {!demo && isLoading ? (
              <p className="px-4 py-3 text-[13px] text-cadence-muted">Loading…</p>
            ) : null}
            {!demo && isError ? (
              <p className="px-4 py-3 text-[13px] text-red-600">Could not load traces.</p>
            ) : null}
            {traces.length === 0 && !isLoading ? (
              <p className="px-4 py-3 text-[13px] text-cadence-muted">No traces yet.</p>
            ) : null}
            {traces.map((t) => {
              const active = t.id === selectedId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full border-b border-cadence-border px-4 py-3 text-left transition-colors ${
                    active ? "bg-[#f0f4ff]" : "hover:bg-cadence-surface"
                  }`}
                >
                  <div className="text-[12px] font-semibold text-cadence-text">{t.label}</div>
                  <div className="mt-0.5 text-[11px] text-cadence-muted">
                    {new Date(t.started_at).toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </div>
                  <div className="mt-0.5 text-[11px] capitalize text-cadence-muted">{t.channel.replace(/_/g, " ")}</div>
                </button>
              );
            })}
          </div>
        </aside>
        <main className="min-h-0 flex-1 overflow-y-auto p-6">
          {!selectedId ? (
            <p className="text-[13px] text-cadence-muted">Select a trace to view details.</p>
          ) : !demo && detailLoading ? (
            <p className="text-[13px] text-cadence-muted">Loading trace…</p>
          ) : !detail ? (
            <p className="text-[13px] text-cadence-muted">Trace not found.</p>
          ) : (
            <div className="mx-auto max-w-2xl space-y-4">
              {detail.thread_title ? (
                <p className="text-[13px] text-cadence-muted">
                  Thread: <span className="font-medium text-cadence-text">{detail.thread_title}</span>
                </p>
              ) : null}
              <TracePanel timeline={timeline} finalPayload={finalPayload} variant="static" />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

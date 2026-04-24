export type TraceListItem = {
  id: string;
  channel: string;
  started_at: string;
  finished_at: string | null;
  status: string;
  correlation_id: string;
  label: string;
};

export type TraceDetail = TraceListItem & {
  langsmith_run_id: string | null;
  langsmith_run_url: string | null;
  execution_plan: unknown;
  cost_usd: number | null;
  quality_score: number | null;
  judge_score: number | null;
  judge_feedback: string | null;
  judge_payload: unknown;
  node_timeline: unknown;
  thread_title: string | null;
};

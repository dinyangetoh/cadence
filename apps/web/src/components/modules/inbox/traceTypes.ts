export type TimelineEntry = { node: string; at: string };

export type TraceFinalPayload = {
  run_id?: string;
  cost_usd?: number;
  quality_score?: number;
  langsmith_run_url?: string | null;
  execution_plan?: {
    primaryIntent?: string;
    reasoning?: string;
    contextNeeded?: string[];
    agentsRequired?: string[];
    sequence?: string[];
  } | null;
  response?: string | null;
  error?: string;
};

import type { TimelineEntry, TraceFinalPayload } from "./traceTypes";

export type { TimelineEntry, TraceFinalPayload } from "./traceTypes";

function TracePanelInner(props: { timeline: TimelineEntry[]; finalPayload: TraceFinalPayload | null }) {
  const { timeline, finalPayload } = props;
  const plan = finalPayload?.execution_plan;
  const err = finalPayload?.error;

  return (
    <>
      {timeline.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {timeline.map((t, i) => (
            <span
              key={`${t.node}-${i}`}
              className="rounded-md border border-[#c5d3f8] bg-[#f0f4ff] px-2 py-0.5 text-[0.75rem] font-medium text-[#3b5bdb]"
            >
              {t.node}
            </span>
          ))}
        </div>
      )}

      {err ? (
        <p className="mt-2.5 text-sm text-red-700">{err}</p>
      ) : finalPayload ? (
        <>
          <div className="mt-2.5 flex flex-wrap gap-5">
            <div className="flex flex-col gap-0.5">
              <span className="text-[0.7rem] font-normal uppercase tracking-wide text-cadence-muted">Cost</span>
              <span className="text-[0.82rem] font-semibold text-cadence-text">
                {finalPayload.cost_usd != null ? `$${Number(finalPayload.cost_usd).toFixed(5)}` : "—"}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[0.7rem] font-normal uppercase tracking-wide text-cadence-muted">Quality</span>
              <span className="text-[0.82rem] font-semibold text-cadence-text">
                {finalPayload.quality_score != null ? `${finalPayload.quality_score}/10` : "—"}
              </span>
            </div>
            {finalPayload.langsmith_run_url ? (
              <div className="flex flex-col gap-0.5">
                <span className="text-[0.7rem] font-normal uppercase tracking-wide text-cadence-muted">Trace</span>
                <a
                  className="text-[0.82rem] font-semibold text-cadence-accent"
                  href={finalPayload.langsmith_run_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in LangSmith ↗
                </a>
              </div>
            ) : null}
          </div>

          {plan ? (
            <div className="mt-3 border-t border-cadence-border pt-2.5">
              <div className="mb-1.5 text-[0.8rem] font-semibold">Concierge Plan</div>
              {plan.reasoning ? (
                <p className="mb-2 text-[0.8rem] leading-relaxed text-cadence-muted">{plan.reasoning}</p>
              ) : null}
              {plan.agentsRequired && plan.agentsRequired.length > 0 ? (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {plan.agentsRequired.map((a) => (
                    <span
                      key={a}
                      className="rounded-md border border-[#c5d3f8] bg-[#f0f4ff] px-2 py-0.5 text-[0.75rem] font-medium text-[#3b5bdb]"
                    >
                      {a}
                    </span>
                  ))}
                </div>
              ) : null}
              {plan.contextNeeded && plan.contextNeeded.length > 0 ? (
                <ul className="m-0 list-disc pl-4 text-[0.78rem] text-cadence-muted">
                  {plan.contextNeeded.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
}

const shellClass =
  "rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface px-4 py-3.5 text-xs text-cadence-muted";

export function TracePanel(props: {
  timeline: TimelineEntry[];
  finalPayload: TraceFinalPayload | null;
  variant?: "collapsible" | "static";
}) {
  const { timeline, finalPayload, variant = "collapsible" } = props;
  if (timeline.length === 0 && !finalPayload) return null;

  const plan = finalPayload?.execution_plan;
  const err = finalPayload?.error;
  const title = (
    <>
      Run trace {plan?.primaryIntent ? `· ${plan.primaryIntent}` : ""}
    </>
  );

  if (variant === "static") {
    return (
      <div className={shellClass}>
        <div className="text-[0.82rem] font-semibold text-cadence-text">{title}</div>
        <TracePanelInner timeline={timeline} finalPayload={finalPayload} />
      </div>
    );
  }

  return (
    <details
      className={`mt-3 ${shellClass} open:border-cadence-border`}
      open={!!err}
    >
      <summary className="cursor-pointer text-[0.82rem] font-semibold text-cadence-text">{title}</summary>
      <TracePanelInner timeline={timeline} finalPayload={finalPayload} />
    </details>
  );
}

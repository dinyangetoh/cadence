import { Injectable, NotFoundException } from "@nestjs/common";

import { PrismaService } from "../common/libs/prisma/PrismaService";

function executionPlanPrimaryIntent(plan: unknown): string | null {
  if (!plan || typeof plan !== "object") return null;
  const pi = (plan as { primaryIntent?: unknown }).primaryIntent;
  return typeof pi === "string" && pi.trim() ? pi.trim() : null;
}

function channelDisplay(channel: string): string {
  switch (channel) {
    case "web":
      return "Inbox";
    case "telegram":
      return "Telegram";
    case "cron_brief":
      return "Morning brief";
    case "cron_nudge":
      return "Nudge";
    default:
      return channel;
  }
}

@Injectable()
export class TracesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const rows = await this.prisma.agentRun.findMany({
      where: { user_id: userId },
      orderBy: { started_at: "desc" },
      take: 100,
      select: {
        id: true,
        channel: true,
        started_at: true,
        finished_at: true,
        status: true,
        correlation_id: true,
        execution_plan: true,
      },
    });
    return rows.map((r) => ({
      id: r.id,
      channel: r.channel,
      started_at: r.started_at.toISOString(),
      finished_at: r.finished_at?.toISOString() ?? null,
      status: r.status,
      correlation_id: r.correlation_id,
      label: executionPlanPrimaryIntent(r.execution_plan) ?? channelDisplay(r.channel),
    }));
  }

  async getById(userId: string, id: string) {
    const row = await this.prisma.agentRun.findFirst({
      where: { id, user_id: userId },
    });
    if (!row) throw new NotFoundException("Trace not found");

    const msg = await this.prisma.chatMessage.findFirst({
      where: { agent_run_id: id, user_id: userId },
      select: { thread: { select: { title: true } } },
    });
    const threadTitle = msg?.thread?.title ?? null;

    return {
      id: row.id,
      channel: row.channel,
      started_at: row.started_at.toISOString(),
      finished_at: row.finished_at?.toISOString() ?? null,
      status: row.status,
      correlation_id: row.correlation_id,
      label: executionPlanPrimaryIntent(row.execution_plan) ?? channelDisplay(row.channel),
      langsmith_run_id: row.langsmith_run_id,
      langsmith_run_url: row.langsmith_run_url,
      execution_plan: row.execution_plan,
      cost_usd: row.cost_usd != null ? Number(row.cost_usd) : null,
      quality_score: row.quality_score != null ? Number(row.quality_score) : null,
      judge_score: row.judge_score != null ? Number(row.judge_score) : null,
      judge_feedback: row.judge_feedback,
      judge_payload: row.judge_payload,
      node_timeline: row.node_timeline,
      thread_title: threadTitle,
    };
  }
}

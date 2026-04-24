import { NotFoundException } from "@nestjs/common";

import { PrismaService } from "../common/libs/prisma/PrismaService";
import { TracesService } from "./TracesService";

describe("TracesService", () => {
  const prisma = {
    agentRun: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    chatMessage: {
      findFirst: jest.fn(),
    },
  };

  beforeEach(() => jest.clearAllMocks());

  it("list maps rows with label from execution_plan", async () => {
    prisma.agentRun.findMany.mockResolvedValue([
      {
        id: "a1",
        channel: "web",
        started_at: new Date("2026-01-01T00:00:00Z"),
        finished_at: null,
        status: "ok",
        correlation_id: "c1",
        execution_plan: { primaryIntent: "  Plan  " },
      },
    ]);
    const svc = new TracesService(prisma as unknown as PrismaService);
    const out = await svc.list("u1");
    expect(out[0].label).toBe("Plan");
  });

  it("list ignores blank primaryIntent in execution plan", async () => {
    prisma.agentRun.findMany.mockResolvedValue([
      {
        id: "a1",
        channel: "telegram",
        started_at: new Date(),
        finished_at: null,
        status: "ok",
        correlation_id: null,
        execution_plan: { primaryIntent: "   " },
      },
    ]);
    const svc = new TracesService(prisma as unknown as PrismaService);
    const out = await svc.list("u1");
    expect(out[0].label).toBe("Telegram");
  });

  it("list uses default channel label for unknown channel", async () => {
    prisma.agentRun.findMany.mockResolvedValue([
      {
        id: "a1",
        channel: "custom_chan",
        started_at: new Date(),
        finished_at: null,
        status: "ok",
        correlation_id: null,
        execution_plan: {},
      },
    ]);
    const svc = new TracesService(prisma as unknown as PrismaService);
    const out = await svc.list("u1");
    expect(out[0].label).toBe("custom_chan");
  });

  it("list uses channel display for unknown execution plan", async () => {
    prisma.agentRun.findMany.mockResolvedValue([
      {
        id: "a1",
        channel: "cron_brief",
        started_at: new Date(),
        finished_at: null,
        status: "ok",
        correlation_id: null,
        execution_plan: null,
      },
    ]);
    const svc = new TracesService(prisma as unknown as PrismaService);
    const out = await svc.list("u1");
    expect(out[0].label).toBe("Morning brief");
  });

  it("getById throws when missing", async () => {
    prisma.agentRun.findFirst.mockResolvedValue(null);
    const svc = new TracesService(prisma as unknown as PrismaService);
    await expect(svc.getById("u1", "00000000-0000-4000-8000-000000000099")).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("getById returns detail", async () => {
    prisma.agentRun.findFirst.mockResolvedValue({
      id: "a1",
      channel: "web",
      started_at: new Date("2026-01-01T00:00:00Z"),
      finished_at: null,
      status: "ok",
      correlation_id: null,
      execution_plan: null,
      langsmith_run_id: null,
      langsmith_run_url: null,
      cost_usd: null,
      quality_score: null,
      judge_score: null,
      judge_feedback: null,
      judge_payload: null,
      node_timeline: null,
    });
    prisma.chatMessage.findFirst.mockResolvedValue({
      thread: { title: "Thread A" },
    });
    const svc = new TracesService(prisma as unknown as PrismaService);
    const out = await svc.getById("u1", "a1");
    expect(out.thread_title).toBe("Thread A");
    expect(out.label).toBe("Inbox");
  });
});

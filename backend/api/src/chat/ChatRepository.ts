import { Injectable } from "@nestjs/common";

import { PrismaService } from "../common/libs/prisma/PrismaService";

@Injectable()
export class ChatRepository {
  constructor(private readonly prisma: PrismaService) {}

  findThreadsForUserWeb(userId: string) {
    return this.prisma.chatThread.findMany({
      where: { user_id: userId, channel: "web" },
      orderBy: [{ last_message_at: "desc" }, { created_at: "desc" }],
      include: {
        messages: { orderBy: { created_at: "desc" }, take: 1 },
      },
    });
  }

  createThreadWeb(userId: string, title: string | null) {
    return this.prisma.chatThread.create({
      data: {
        user_id: userId,
        channel: "web",
        title,
      },
    });
  }

  findThreadOwned(threadId: string, userId: string) {
    return this.prisma.chatThread.findFirst({
      where: { id: threadId, user_id: userId },
    });
  }

  findMessagesForThread(threadId: string, userId: string) {
    return this.prisma.chatMessage.findMany({
      where: { thread_id: threadId, user_id: userId },
      orderBy: { created_at: "asc" },
    });
  }

  createUserMessageAndTouchThread(params: {
    thread_id: string;
    user_id: string;
    content: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const msg = await tx.chatMessage.create({
        data: {
          thread_id: params.thread_id,
          user_id: params.user_id,
          role: "user",
          content: params.content,
          channel: "web",
        },
      });
      await tx.chatThread.update({
        where: { id: params.thread_id },
        data: { last_message_at: new Date() },
      });
      return msg;
    });
  }

  createCommitmentOpen(userId: string, title: string) {
    return this.prisma.commitment.create({
      data: {
        user_id: userId,
        title,
        type: "personal",
        priority: "medium",
        status: "open",
      },
    });
  }
}

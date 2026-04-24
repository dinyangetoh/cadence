import { Injectable, NotFoundException } from "@nestjs/common";

import { mapChatMessageToOut, mapThreadSummary } from "./chat.mapper";
import { ChatRepository } from "./ChatRepository";

@Injectable()
export class ChatThreadService {
  constructor(private readonly repo: ChatRepository) {}

  async listThreads(userId: string) {
    const threads = await this.repo.findThreadsForUserWeb(userId);
    return threads.map((t) => mapThreadSummary(t));
  }

  async createThread(userId: string, title: string | null) {
    const t = await this.repo.createThreadWeb(userId, title?.trim() || null);
    return { thread_id: t.id };
  }

  async listMessages(userId: string, threadId: string) {
    const thread = await this.repo.findThreadOwned(threadId, userId);
    if (!thread) throw new NotFoundException("Thread not found");
    const rows = await this.repo.findMessagesForThread(threadId, userId);
    return rows.map((m) => mapChatMessageToOut(m));
  }
}

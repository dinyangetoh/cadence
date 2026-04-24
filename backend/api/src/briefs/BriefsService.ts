import { Injectable } from "@nestjs/common";

import { BriefsRepository } from "./BriefsRepository";

@Injectable()
export class BriefsService {
  constructor(private readonly repo: BriefsRepository) {}

  async today(userId: string) {
    const day = new Date();
    const start = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()));
    const row = await this.repo.findDailyBriefForUserDay(userId, start);
    if (!row) return { has_brief: false as const, day: null, body: null };
    return {
      has_brief: true as const,
      day: row.day.toISOString().slice(0, 10),
      body: row.body,
    };
  }
}

import { Controller, Get, UseGuards } from "@nestjs/common";

import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { PrismaService } from "../common/libs/prisma/PrismaService";

@Controller("briefs")
@UseGuards(JwtAuthGuard)
export class BriefsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("today")
  async today(@CurrentUser() user: AuthUser) {
    const day = new Date();
    const start = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()));
    const row = await this.prisma.dailyBrief.findFirst({
      where: { user_id: user.id, day: start },
    });
    if (!row) return { has_brief: false as const, day: null, body: null };
    return {
      has_brief: true as const,
      day: row.day.toISOString().slice(0, 10),
      body: row.body,
    };
  }
}

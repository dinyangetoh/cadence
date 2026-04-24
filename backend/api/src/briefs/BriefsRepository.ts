import { Injectable } from "@nestjs/common";

import { PrismaService } from "../common/libs/prisma/PrismaService";

@Injectable()
export class BriefsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findDailyBriefForUserDay(userId: string, dayStart: Date) {
    return this.prisma.dailyBrief.findFirst({
      where: { user_id: userId, day: dayStart },
    });
  }
}

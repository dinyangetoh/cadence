import { Injectable } from "@nestjs/common";
import { Prisma } from "@generated/prisma";

import { PrismaService } from "../common/libs/prisma/PrismaService";

@Injectable()
export class SettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserSettings(userId: string) {
    return this.prisma.userSettings.findUnique({ where: { user_id: userId } });
  }

  upsertModelOverrides(userId: string, json: Prisma.InputJsonValue) {
    return this.prisma.userSettings.upsert({
      where: { user_id: userId },
      create: { user_id: userId, model_overrides: json },
      update: { model_overrides: json },
    });
  }
}

import { Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";
import { Type } from "class-transformer";
import { IsObject } from "class-validator";
import { Prisma } from "@generated/prisma";

import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { PrismaService } from "../common/libs/prisma/PrismaService";

class ModelOverridesPatchDto {
  @IsObject()
  @Type(() => Object)
  model_overrides!: Record<string, unknown>;
}

@Controller("settings")
@UseGuards(JwtAuthGuard)
export class SettingsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("models")
  async getModels(@CurrentUser() user: AuthUser) {
    const row = await this.prisma.userSettings.findUnique({ where: { user_id: user.id } });
    return { model_overrides: (row?.model_overrides as Record<string, unknown>) ?? {} };
  }

  @Patch("models")
  async patchModels(@CurrentUser() user: AuthUser, @Body() body: ModelOverridesPatchDto) {
    const row = await this.prisma.userSettings.findUnique({ where: { user_id: user.id } });
    const merged = { ...(row?.model_overrides as Record<string, unknown>), ...body.model_overrides };
    const json = JSON.parse(JSON.stringify(merged)) as Prisma.InputJsonValue;
    const saved = await this.prisma.userSettings.upsert({
      where: { user_id: user.id },
      create: { user_id: user.id, model_overrides: json },
      update: { model_overrides: json },
    });
    return { model_overrides: (saved.model_overrides as Record<string, unknown>) ?? {} };
  }
}

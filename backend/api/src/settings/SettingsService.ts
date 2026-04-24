import { Injectable } from "@nestjs/common";
import { Prisma } from "@generated/prisma";

import type { ModelOverridesPatchDto } from "./dto/ModelOverridesPatchDto";
import { SettingsRepository } from "./SettingsRepository";

@Injectable()
export class SettingsService {
  constructor(private readonly repo: SettingsRepository) {}

  async getModels(userId: string) {
    const row = await this.repo.findUserSettings(userId);
    return { model_overrides: (row?.model_overrides as Record<string, unknown>) ?? {} };
  }

  async patchModels(userId: string, body: ModelOverridesPatchDto) {
    const row = await this.repo.findUserSettings(userId);
    const merged = { ...(row?.model_overrides as Record<string, unknown>), ...body.model_overrides };
    const json = JSON.parse(JSON.stringify(merged)) as Prisma.InputJsonValue;
    const saved = await this.repo.upsertModelOverrides(userId, json);
    return { model_overrides: (saved.model_overrides as Record<string, unknown>) ?? {} };
  }
}

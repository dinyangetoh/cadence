import { Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";

import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { ModelOverridesPatchDto } from "./dto/ModelOverridesPatchDto";
import { SettingsService } from "./SettingsService";

@Controller("settings")
@UseGuards(JwtAuthGuard)
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get("models")
  getModels(@CurrentUser() user: AuthUser) {
    return this.settings.getModels(user.id);
  }

  @Patch("models")
  patchModels(@CurrentUser() user: AuthUser, @Body() body: ModelOverridesPatchDto) {
    return this.settings.patchModels(user.id, body);
  }
}

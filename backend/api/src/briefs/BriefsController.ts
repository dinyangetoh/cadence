import { Controller, Get, UseGuards } from "@nestjs/common";

import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { BriefsService } from "./BriefsService";

@Controller("briefs")
@UseGuards(JwtAuthGuard)
export class BriefsController {
  constructor(private readonly briefs: BriefsService) {}

  @Get("today")
  today(@CurrentUser() user: AuthUser) {
    return this.briefs.today(user.id);
  }
}

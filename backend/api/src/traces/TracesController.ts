import { Controller, Get, Param, ParseUUIDPipe, UseGuards } from "@nestjs/common";

import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { TracesService } from "./TracesService";

@Controller("traces")
@UseGuards(JwtAuthGuard)
export class TracesController {
  constructor(private readonly traces: TracesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.traces.list(user.id);
  }

  @Get(":id")
  getOne(@CurrentUser() user: AuthUser, @Param("id", new ParseUUIDPipe({ version: "4" })) id: string) {
    return this.traces.getById(user.id, id);
  }
}

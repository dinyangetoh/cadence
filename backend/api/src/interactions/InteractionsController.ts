import { Body, Controller, Get, Post, Query, UseGuards } from "@nestjs/common";

import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { InteractionCreateDto } from "./dto/InteractionCreateDto";
import { InteractionService } from "./InteractionService";

@Controller("interactions")
@UseGuards(JwtAuthGuard)
export class InteractionsController {
  constructor(private readonly interactions: InteractionService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query("person_id") personId: string | undefined,
  ) {
    return this.interactions.list(user.id, personId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: InteractionCreateDto) {
    return this.interactions.create(user.id, body);
  }
}

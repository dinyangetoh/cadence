import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";

import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { InteractionLogBodyDto } from "../interactions/dto/InteractionLogBodyDto";
import { InteractionService } from "../interactions/InteractionService";
import { PersonCreateDto } from "./dto/PersonCreateDto";
import { PersonPatchDto } from "./dto/PersonPatchDto";
import { PeopleService } from "./PeopleService";

@Controller("people")
@UseGuards(JwtAuthGuard)
export class PeopleController {
  constructor(
    private readonly people: PeopleService,
    private readonly interactions: InteractionService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.people.list(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: PersonCreateDto) {
    return this.people.create(user.id, body);
  }

  @Patch(":personId")
  patch(
    @CurrentUser() user: AuthUser,
    @Param("personId") personId: string,
    @Body() body: PersonPatchDto,
  ) {
    return this.people.patch(user.id, personId, body);
  }

  @Get(":personId/interactions")
  listInteractions(@CurrentUser() user: AuthUser, @Param("personId") personId: string) {
    return this.interactions.listForPerson(user.id, personId);
  }

  @Post(":personId/interactions")
  createInteraction(
    @CurrentUser() user: AuthUser,
    @Param("personId") personId: string,
    @Body() body: InteractionLogBodyDto,
  ) {
    return this.interactions.createForPerson(user.id, personId, body);
  }
}

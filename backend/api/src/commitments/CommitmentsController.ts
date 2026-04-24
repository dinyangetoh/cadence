import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";

import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { CommitmentsService } from "./CommitmentsService";
import { CommitmentCreateDto } from "./dto/CommitmentCreateDto";
import { CommitmentPatchDto } from "./dto/CommitmentPatchDto";

@Controller("commitments")
@UseGuards(JwtAuthGuard)
export class CommitmentsController {
  constructor(private readonly commitments: CommitmentsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query("status_filter") statusFilter?: string) {
    return this.commitments.list(user.id, statusFilter);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: CommitmentCreateDto) {
    return this.commitments.create(user.id, body);
  }

  @Patch(":commitmentId")
  patch(
    @CurrentUser() user: AuthUser,
    @Param("commitmentId") commitmentId: string,
    @Body() body: CommitmentPatchDto,
  ) {
    return this.commitments.patch(user.id, commitmentId, body);
  }
}

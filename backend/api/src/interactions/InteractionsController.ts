import { Body, Controller, Get, NotFoundException, Post, Query, UseGuards } from "@nestjs/common";
import { IsOptional, IsString, IsUUID } from "class-validator";

import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { PrismaService } from "../common/libs/prisma/PrismaService";

class InteractionCreateDto {
  @IsUUID()
  person_id!: string;
  @IsString() summary!: string;
  @IsOptional() @IsString() channel?: string;
  @IsOptional() @IsString() sentiment?: string | null;
}

@Controller("interactions")
@UseGuards(JwtAuthGuard)
export class InteractionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query("person_id") personId: string | undefined,
  ) {
    if (personId) {
      const person = await this.prisma.person.findFirst({
        where: { id: personId, user_id: user.id },
      });
      if (!person) throw new NotFoundException("Person not found");
    }
    const rows = await this.prisma.interaction.findMany({
      where: {
        user_id: user.id,
        ...(personId ? { person_id: personId } : {}),
      },
      orderBy: { occurred_at: "desc" },
      take: 200,
    });
    return rows.map((i) => ({
      id: i.id,
      person_id: i.person_id,
      channel: i.channel,
      summary: i.summary,
      sentiment: i.sentiment,
      occurred_at: i.occurred_at.toISOString(),
    }));
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() body: InteractionCreateDto) {
    const person = await this.prisma.person.findFirst({
      where: { id: body.person_id, user_id: user.id },
    });
    if (!person) throw new NotFoundException("Person not found");
    const row = await this.prisma.interaction.create({
      data: {
        user_id: user.id,
        person_id: body.person_id,
        channel: body.channel ?? "web",
        summary: body.summary,
        sentiment: body.sentiment ?? null,
      },
    });
    return {
      id: row.id,
      person_id: row.person_id,
      channel: row.channel,
      summary: row.summary,
      sentiment: row.sentiment,
      occurred_at: row.occurred_at.toISOString(),
    };
  }
}

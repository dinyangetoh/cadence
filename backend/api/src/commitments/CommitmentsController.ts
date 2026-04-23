import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { IsOptional, IsString, MinLength } from "class-validator";

import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { PrismaService } from "../common/libs/prisma/PrismaService";

class CommitmentCreateDto {
  @IsString() @MinLength(1) title!: string;
  @IsOptional() @IsString() type?: string;
  @IsOptional() @IsString() priority?: string;
  @IsOptional() @IsString() due_date?: string | null;
  @IsOptional() @IsString() notes?: string | null;
}

class CommitmentPatchDto {
  @IsOptional() @IsString() title?: string | null;
  @IsOptional() @IsString() type?: string | null;
  @IsOptional() @IsString() priority?: string | null;
  @IsOptional() @IsString() due_date?: string | null;
  @IsOptional() @IsString() status?: string | null;
  @IsOptional() @IsString() notes?: string | null;
}

@Controller("commitments")
@UseGuards(JwtAuthGuard)
export class CommitmentsController {
  constructor(private readonly prisma: PrismaService) {}

  private toOut(c: {
    id: string;
    title: string;
    type: string;
    priority: string;
    due_date: Date | null;
    status: string;
    notes: string | null;
  }) {
    return {
      id: c.id,
      title: c.title,
      type: c.type,
      priority: c.priority,
      due_date: c.due_date ? c.due_date.toISOString().slice(0, 10) : null,
      status: c.status,
      notes: c.notes,
    };
  }

  @Get()
  async list(@CurrentUser() user: AuthUser, @Query("status_filter") statusFilter?: string) {
    const rows = await this.prisma.commitment.findMany({
      where: {
        user_id: user.id,
        ...(statusFilter ? { status: statusFilter } : {}),
      },
      orderBy: [{ due_date: "asc" }, { title: "asc" }],
    });
    return rows.map((c) => this.toOut(c));
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() body: CommitmentCreateDto) {
    const c = await this.prisma.commitment.create({
      data: {
        user_id: user.id,
        title: body.title.trim(),
        type: body.type ?? "personal",
        priority: body.priority ?? "medium",
        due_date: body.due_date ? new Date(body.due_date) : null,
        notes: body.notes ?? null,
      },
    });
    return this.toOut(c);
  }

  @Patch(":commitmentId")
  async patch(
    @CurrentUser() user: AuthUser,
    @Param("commitmentId") commitmentId: string,
    @Body() body: CommitmentPatchDto,
  ) {
    const existing = await this.prisma.commitment.findFirst({
      where: { id: commitmentId, user_id: user.id },
    });
    if (!existing) throw new NotFoundException("Commitment not found");
    const data: Record<string, unknown> = {};
    if (body.title !== undefined) data.title = body.title?.trim();
    if (body.type !== undefined) data.type = body.type;
    if (body.priority !== undefined) data.priority = body.priority;
    if (body.due_date !== undefined)
      data.due_date = body.due_date ? new Date(body.due_date) : null;
    if (body.status !== undefined) data.status = body.status;
    if (body.notes !== undefined) data.notes = body.notes;
    const c = await this.prisma.commitment.update({
      where: { id: commitmentId },
      data,
    });
    return this.toOut(c);
  }
}

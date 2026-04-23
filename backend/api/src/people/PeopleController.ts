import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { Type } from "class-transformer";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateIf,
} from "class-validator";
import { CurrentUser } from "../auth/CurrentUser";
import type { AuthUser } from "../auth/AuthService";
import { JwtAuthGuard } from "../auth/JwtAuthGuard";
import { PrismaService } from "../common/libs/prisma/PrismaService";
import { relationshipHealth } from "./relationshipHealth";

const RISK = new Set(["green", "amber", "red"]);

class PersonCreateDto {
  @IsString()
  name!: string;
  @IsOptional() @IsString() relationship_type?: string;
  @IsOptional() @IsString() priority?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) contact_cadence_days?: number;
  @IsOptional() @IsString() last_contact_date?: string | null;
  @IsOptional() aum_usd?: string | number | null;
  @IsOptional() @ValidateIf((_, v) => v != null) @IsIn(["green", "amber", "red"]) risk_level?:
    | "green"
    | "amber"
    | "red"
    | null;
  @IsOptional() @IsString() life_event_notes?: string | null;
  @IsOptional() @IsString() cultural_context?: string | null;
  @IsOptional() @IsString() notes?: string | null;
  @IsOptional() @IsString() renewal_date?: string | null;
}

class PersonPatchDto {
  @IsOptional() @IsString() name?: string | null;
  @IsOptional() @IsString() relationship_type?: string | null;
  @IsOptional() @IsString() priority?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() contact_cadence_days?: number | null;
  @IsOptional() @IsString() last_contact_date?: string | null;
  @IsOptional() aum_usd?: string | number | null;
  @IsOptional() @IsString() risk_level?: string | null;
  @IsOptional() @IsString() life_event_notes?: string | null;
  @IsOptional() @IsString() cultural_context?: string | null;
  @IsOptional() @IsString() notes?: string | null;
  @IsOptional() @IsString() renewal_date?: string | null;
}

class InteractionCreateDto {
  @IsString() summary!: string;
  @IsOptional() @IsString() channel?: string;
  @IsOptional() @IsString() sentiment?: string | null;
}

@Controller("people")
@UseGuards(JwtAuthGuard)
export class PeopleController {
  constructor(private readonly prisma: PrismaService) {}

  private toPersonOut(p: {
    id: string;
    name: string;
    relationship_type: string;
    priority: string;
    contact_cadence_days: number;
    last_contact_date: Date | null;
    aum_usd: { toString(): string } | null;
    risk_level: string | null;
    life_event_notes: string | null;
    cultural_context: string | null;
    notes: string | null;
    renewal_date: Date | null;
  }) {
    return {
      id: p.id,
      name: p.name,
      relationship_type: p.relationship_type,
      priority: p.priority,
      contact_cadence_days: p.contact_cadence_days,
      last_contact_date: p.last_contact_date ? p.last_contact_date.toISOString().slice(0, 10) : null,
      aum_usd: p.aum_usd != null ? String(p.aum_usd) : null,
      risk_level: p.risk_level,
      life_event_notes: p.life_event_notes,
      cultural_context: p.cultural_context,
      notes: p.notes,
      renewal_date: p.renewal_date ? p.renewal_date.toISOString().slice(0, 10) : null,
      health: relationshipHealth(p),
    };
  }

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    const rows = await this.prisma.person.findMany({ where: { user_id: user.id } });
    const riskRank = (r: string | null) =>
      r === "red" ? 0 : r === "amber" ? 1 : r === "green" ? 2 : 3;
    rows.sort((a, b) => {
      const rd = riskRank(a.risk_level) - riskRank(b.risk_level);
      if (rd !== 0) return rd;
      const ad = a.renewal_date?.getTime() ?? Infinity;
      const bd = b.renewal_date?.getTime() ?? Infinity;
      if (ad !== bd) return ad - bd;
      const am = a.aum_usd ? Number(a.aum_usd) : -Infinity;
      const bm = b.aum_usd ? Number(b.aum_usd) : -Infinity;
      if (am !== bm) return bm - am;
      return a.name.localeCompare(b.name);
    });
    return rows.map((p) => this.toPersonOut(p));
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() body: PersonCreateDto) {
    const p = await this.prisma.person.create({
      data: {
        user_id: user.id,
        name: body.name.trim(),
        relationship_type: body.relationship_type ?? "friend",
        priority: body.priority ?? "medium",
        contact_cadence_days: body.contact_cadence_days ?? 14,
        last_contact_date: body.last_contact_date ? new Date(body.last_contact_date) : null,
        aum_usd:
          body.aum_usd === null || body.aum_usd === undefined
            ? null
            : String(body.aum_usd),
        risk_level: body.risk_level ?? null,
        life_event_notes: body.life_event_notes ?? null,
        cultural_context: body.cultural_context ?? null,
        notes: body.notes ?? null,
        renewal_date: body.renewal_date ? new Date(body.renewal_date) : null,
      },
    });
    return this.toPersonOut(p);
  }

  @Patch(":personId")
  async patch(
    @CurrentUser() user: AuthUser,
    @Param("personId") personId: string,
    @Body() body: PersonPatchDto,
  ) {
    const existing = await this.prisma.person.findFirst({
      where: { id: personId, user_id: user.id },
    });
    if (!existing) throw new NotFoundException("Person not found");
    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = body.name?.trim();
    if (body.relationship_type !== undefined) data.relationship_type = body.relationship_type;
    if (body.priority !== undefined) data.priority = body.priority;
    if (body.contact_cadence_days !== undefined) data.contact_cadence_days = body.contact_cadence_days;
    if (body.last_contact_date !== undefined)
      data.last_contact_date = body.last_contact_date ? new Date(body.last_contact_date) : null;
    if (body.aum_usd !== undefined)
      data.aum_usd =
        body.aum_usd === null || body.aum_usd === undefined ? null : String(body.aum_usd);
    if (body.risk_level !== undefined) {
      if (body.risk_level != null) {
        const s = String(body.risk_level).toLowerCase();
        if (!RISK.has(s)) throw new BadRequestException("risk_level must be green, amber, or red");
        data.risk_level = s;
      } else data.risk_level = null;
    }
    if (body.life_event_notes !== undefined) data.life_event_notes = body.life_event_notes;
    if (body.cultural_context !== undefined) data.cultural_context = body.cultural_context;
    if (body.notes !== undefined) data.notes = body.notes;
    if (body.renewal_date !== undefined)
      data.renewal_date = body.renewal_date ? new Date(body.renewal_date) : null;
    const p = await this.prisma.person.update({
      where: { id: personId },
      data,
    });
    return this.toPersonOut(p);
  }

  @Get(":personId/interactions")
  async listInteractions(
    @CurrentUser() user: AuthUser,
    @Param("personId") personId: string,
  ) {
    const person = await this.prisma.person.findFirst({
      where: { id: personId, user_id: user.id },
    });
    if (!person) throw new NotFoundException("Person not found");
    const rows = await this.prisma.interaction.findMany({
      where: { person_id: personId, user_id: user.id },
      orderBy: { occurred_at: "desc" },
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

  @Post(":personId/interactions")
  async createInteraction(
    @CurrentUser() user: AuthUser,
    @Param("personId") personId: string,
    @Body() body: InteractionCreateDto,
  ) {
    const person = await this.prisma.person.findFirst({
      where: { id: personId, user_id: user.id },
    });
    if (!person) throw new NotFoundException("Person not found");
    const row = await this.prisma.interaction.create({
      data: {
        user_id: user.id,
        person_id: personId,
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

import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";

import type { PersonCreateDto } from "./dto/PersonCreateDto";
import type { PersonPatchDto } from "./dto/PersonPatchDto";
import { mapPersonToOut } from "./person.mapper";
import { PeopleRepository } from "./PeopleRepository";

const RISK = new Set(["green", "amber", "red"]);

@Injectable()
export class PeopleService {
  constructor(private readonly repo: PeopleRepository) {}

  async list(userId: string) {
    const rows = await this.repo.findManyForUser(userId);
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
    return rows.map((p) => mapPersonToOut(p));
  }

  async create(userId: string, body: PersonCreateDto) {
    const p = await this.repo.createForUser(userId, {
      name: body.name.trim(),
      relationship_type: body.relationship_type ?? "friend",
      priority: body.priority ?? "medium",
      contact_cadence_days: body.contact_cadence_days ?? 14,
      last_contact_date: body.last_contact_date ? new Date(body.last_contact_date) : null,
      aum_usd:
        body.aum_usd === null || body.aum_usd === undefined ? null : String(body.aum_usd),
      risk_level: body.risk_level ?? null,
      life_event_notes: body.life_event_notes ?? null,
      cultural_context: body.cultural_context ?? null,
      notes: body.notes ?? null,
      renewal_date: body.renewal_date ? new Date(body.renewal_date) : null,
    });
    return mapPersonToOut(p);
  }

  async patch(userId: string, personId: string, body: PersonPatchDto) {
    const existing = await this.repo.findFirstByIdAndUser(personId, userId);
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
    const p = await this.repo.updateById(personId, data);
    return mapPersonToOut(p);
  }
}

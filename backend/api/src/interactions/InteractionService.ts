import { Injectable, NotFoundException } from "@nestjs/common";

import type { InteractionCreateDto } from "./dto/InteractionCreateDto";
import type { InteractionLogBodyDto } from "./dto/InteractionLogBodyDto";
import { mapInteractionToOut } from "./interaction.mapper";
import { InteractionRepository } from "./InteractionRepository";

@Injectable()
export class InteractionService {
  constructor(private readonly repo: InteractionRepository) {}

  async list(userId: string, personId?: string) {
    if (personId) {
      const person = await this.repo.findPersonByIdAndUser(personId, userId);
      if (!person) throw new NotFoundException("Person not found");
    }
    const rows = await this.repo.findManyForUser(userId, personId);
    return rows.map((i) => mapInteractionToOut(i));
  }

  async create(userId: string, body: InteractionCreateDto) {
    const person = await this.repo.findPersonByIdAndUser(body.person_id, userId);
    if (!person) throw new NotFoundException("Person not found");
    const row = await this.repo.create({
      user_id: userId,
      person_id: body.person_id,
      channel: body.channel ?? "web",
      summary: body.summary,
      sentiment: body.sentiment ?? null,
    });
    return mapInteractionToOut(row);
  }

  async listForPerson(userId: string, personId: string) {
    const person = await this.repo.findPersonByIdAndUser(personId, userId);
    if (!person) throw new NotFoundException("Person not found");
    const rows = await this.repo.findManyForPerson(personId, userId);
    return rows.map((i) => mapInteractionToOut(i));
  }

  async createForPerson(userId: string, personId: string, body: InteractionLogBodyDto) {
    const person = await this.repo.findPersonByIdAndUser(personId, userId);
    if (!person) throw new NotFoundException("Person not found");
    const row = await this.repo.create({
      user_id: userId,
      person_id: personId,
      channel: body.channel ?? "web",
      summary: body.summary,
      sentiment: body.sentiment ?? null,
    });
    return mapInteractionToOut(row);
  }
}

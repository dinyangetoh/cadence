import { Injectable, NotFoundException } from "@nestjs/common";

import type { CommitmentCreateDto } from "./dto/CommitmentCreateDto";
import type { CommitmentPatchDto } from "./dto/CommitmentPatchDto";
import { mapCommitmentToOut } from "./commitment.mapper";
import { CommitmentsRepository } from "./CommitmentsRepository";

@Injectable()
export class CommitmentsService {
  constructor(private readonly repo: CommitmentsRepository) {}

  async list(userId: string, statusFilter?: string) {
    const rows = await this.repo.findManyForUser(userId, statusFilter);
    return rows.map((c) => mapCommitmentToOut(c));
  }

  async create(userId: string, body: CommitmentCreateDto) {
    const c = await this.repo.createForUser(userId, {
      title: body.title.trim(),
      type: body.type ?? "personal",
      priority: body.priority ?? "medium",
      due_date: body.due_date ? new Date(body.due_date) : null,
      notes: body.notes ?? null,
    });
    return mapCommitmentToOut(c);
  }

  async patch(userId: string, commitmentId: string, body: CommitmentPatchDto) {
    const existing = await this.repo.findFirstByIdAndUser(commitmentId, userId);
    if (!existing) throw new NotFoundException("Commitment not found");
    const data: Record<string, unknown> = {};
    if (body.title !== undefined) data.title = body.title?.trim();
    if (body.type !== undefined) data.type = body.type;
    if (body.priority !== undefined) data.priority = body.priority;
    if (body.due_date !== undefined)
      data.due_date = body.due_date ? new Date(body.due_date) : null;
    if (body.status !== undefined) data.status = body.status;
    if (body.notes !== undefined) data.notes = body.notes;
    const c = await this.repo.updateById(commitmentId, data);
    return mapCommitmentToOut(c);
  }
}

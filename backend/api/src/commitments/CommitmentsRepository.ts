import { Injectable } from "@nestjs/common";

import { PrismaService } from "../common/libs/prisma/PrismaService";

@Injectable()
export class CommitmentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findManyForUser(userId: string, statusFilter?: string) {
    return this.prisma.commitment.findMany({
      where: {
        user_id: userId,
        ...(statusFilter ? { status: statusFilter } : {}),
      },
      orderBy: [{ due_date: "asc" }, { title: "asc" }],
    });
  }

  createForUser(
    userId: string,
    data: {
      title: string;
      type: string;
      priority: string;
      due_date: Date | null;
      notes: string | null;
    },
  ) {
    return this.prisma.commitment.create({
      data: {
        user_id: userId,
        title: data.title,
        type: data.type,
        priority: data.priority,
        due_date: data.due_date,
        notes: data.notes,
      },
    });
  }

  findFirstByIdAndUser(commitmentId: string, userId: string) {
    return this.prisma.commitment.findFirst({
      where: { id: commitmentId, user_id: userId },
    });
  }

  updateById(commitmentId: string, data: Record<string, unknown>) {
    return this.prisma.commitment.update({
      where: { id: commitmentId },
      data,
    });
  }
}

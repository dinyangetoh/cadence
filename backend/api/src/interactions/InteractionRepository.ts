import { Injectable } from "@nestjs/common";

import { PrismaService } from "../common/libs/prisma/PrismaService";

@Injectable()
export class InteractionRepository {
  constructor(private readonly prisma: PrismaService) {}

  findPersonByIdAndUser(personId: string, userId: string) {
    return this.prisma.person.findFirst({
      where: { id: personId, user_id: userId },
    });
  }

  findManyForUser(userId: string, personId?: string) {
    return this.prisma.interaction.findMany({
      where: {
        user_id: userId,
        ...(personId ? { person_id: personId } : {}),
      },
      orderBy: { occurred_at: "desc" },
      take: 200,
    });
  }

  findManyForPerson(personId: string, userId: string) {
    return this.prisma.interaction.findMany({
      where: { person_id: personId, user_id: userId },
      orderBy: { occurred_at: "desc" },
    });
  }

  create(data: {
    user_id: string;
    person_id: string;
    channel: string;
    summary: string;
    sentiment: string | null;
  }) {
    return this.prisma.interaction.create({ data });
  }
}

import { Injectable } from "@nestjs/common";

import { PrismaService } from "../common/libs/prisma/PrismaService";

@Injectable()
export class PeopleRepository {
  constructor(private readonly prisma: PrismaService) {}

  findManyForUser(userId: string) {
    return this.prisma.person.findMany({ where: { user_id: userId } });
  }

  createForUser(
    userId: string,
    data: {
      name: string;
      relationship_type: string;
      priority: string;
      contact_cadence_days: number;
      last_contact_date: Date | null;
      aum_usd: string | null;
      risk_level: string | null;
      life_event_notes: string | null;
      cultural_context: string | null;
      notes: string | null;
      renewal_date: Date | null;
    },
  ) {
    return this.prisma.person.create({
      data: {
        user_id: userId,
        ...data,
      },
    });
  }

  findFirstByIdAndUser(personId: string, userId: string) {
    return this.prisma.person.findFirst({
      where: { id: personId, user_id: userId },
    });
  }

  updateById(personId: string, data: Record<string, unknown>) {
    return this.prisma.person.update({
      where: { id: personId },
      data,
    });
  }
}

import { Injectable } from "@nestjs/common";

import { PrismaService } from "../common/libs/prisma/PrismaService";

@Injectable()
export class CalendarConnectionRepository {
  constructor(private readonly prisma: PrismaService) {}

  findGoogleForUser(userId: string) {
    return this.prisma.calendarConnection.findFirst({
      where: { user_id: userId, provider: "google" },
    });
  }

  updateRefreshToken(connectionId: string, refresh_token_encrypted: string) {
    return this.prisma.calendarConnection.update({
      where: { id: connectionId },
      data: { refresh_token_encrypted },
    });
  }

  createGoogle(userId: string, refresh_token_encrypted: string) {
    return this.prisma.calendarConnection.create({
      data: {
        user_id: userId,
        provider: "google",
        refresh_token_encrypted,
      },
    });
  }
}

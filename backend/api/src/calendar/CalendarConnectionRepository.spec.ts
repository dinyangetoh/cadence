import { PrismaService } from "../common/libs/prisma/PrismaService";
import { CalendarConnectionRepository } from "./CalendarConnectionRepository";

describe("CalendarConnectionRepository", () => {
  it("findGoogleForUser updateRefreshToken createGoogle", async () => {
    const prisma = {
      calendarConnection: {
        findFirst: jest.fn(),
        update: jest.fn(),
        create: jest.fn(),
      },
    };
    const repo = new CalendarConnectionRepository(prisma as unknown as PrismaService);
    await repo.findGoogleForUser("u1");
    await repo.updateRefreshToken("c1", "tok");
    await repo.createGoogle("u1", "tok");
    expect(prisma.calendarConnection.findFirst).toHaveBeenCalledWith({
      where: { user_id: "u1", provider: "google" },
    });
    expect(prisma.calendarConnection.update).toHaveBeenCalled();
    expect(prisma.calendarConnection.create).toHaveBeenCalled();
  });
});

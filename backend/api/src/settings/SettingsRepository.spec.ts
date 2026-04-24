import { PrismaService } from "../common/libs/prisma/PrismaService";
import { SettingsRepository } from "./SettingsRepository";

describe("SettingsRepository", () => {
  it("findUserSettings and upsertModelOverrides", async () => {
    const prisma = {
      userSettings: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({ model_overrides: {} }),
      },
    };
    const repo = new SettingsRepository(prisma as unknown as PrismaService);
    await repo.findUserSettings("u1");
    await repo.upsertModelOverrides("u1", { a: 1 } as never);
    expect(prisma.userSettings.findUnique).toHaveBeenCalledWith({ where: { user_id: "u1" } });
    expect(prisma.userSettings.upsert).toHaveBeenCalled();
  });
});

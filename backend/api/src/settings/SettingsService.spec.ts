import { SettingsService } from "./SettingsService";
import { SettingsRepository } from "./SettingsRepository";

describe("SettingsService", () => {
  const repo = {
    findUserSettings: jest.fn(),
    upsertModelOverrides: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it("getModels returns empty object when no row", async () => {
    repo.findUserSettings.mockResolvedValue(null);
    const svc = new SettingsService(repo as unknown as SettingsRepository);
    const out = await svc.getModels("u1");
    expect(out.model_overrides).toEqual({});
  });

  it("patchModels merges and saves", async () => {
    repo.findUserSettings.mockResolvedValue({ model_overrides: { a: 1 } });
    repo.upsertModelOverrides.mockResolvedValue({ model_overrides: { a: 1, b: 2 } });
    const svc = new SettingsService(repo as unknown as SettingsRepository);
    const out = await svc.patchModels("u1", { model_overrides: { b: 2 } } as never);
    expect(out.model_overrides).toEqual({ a: 1, b: 2 });
    expect(repo.upsertModelOverrides).toHaveBeenCalled();
  });
});

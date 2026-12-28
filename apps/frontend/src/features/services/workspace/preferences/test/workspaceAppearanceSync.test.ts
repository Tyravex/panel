import type { User } from "@/entities/User";
import { beforeEach, expect, it, vi } from "vitest";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { saveWorkspaceAppearance } from "../workspaceAppearanceSync";
import { defaultWorkspacePreferences } from "../useWorkspacePreferences";
const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock("@/shared/api/client", () => ({ api: mocks }));
beforeEach(() => {
  vi.resetAllMocks();
  useAuthStore.setState({ user: { id: 701 } as User, sessionVersion: 3 });
});
it("serializes saves and does not send a queued update after an account switch", async () => {
  let finish!: () => void;
  mocks.patch.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const first = saveWorkspaceAppearance(701, 3, defaultWorkspacePreferences);
  const next = saveWorkspaceAppearance(701, 3, {
    ...defaultWorkspacePreferences,
    navigation: "top",
  });
  await Promise.resolve();
  await Promise.resolve();
  useAuthStore.setState({ user: { id: 702 } as User, sessionVersion: 4 });
  finish();
  await expect(first).rejects.toThrow("APPEARANCE_SESSION_CHANGED");
  await expect(next).rejects.toThrow("APPEARANCE_SESSION_CHANGED");
  expect(mocks.patch).toHaveBeenCalledTimes(1);
});

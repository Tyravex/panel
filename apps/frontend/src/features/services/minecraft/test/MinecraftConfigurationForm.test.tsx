// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MinecraftConfigurationForm } from "../MinecraftConfigurationForm";
import { api } from "@/shared/api/client";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/api/client", () => ({
  api: { get: vi.fn(), patch: vi.fn() },
}));
vi.mock("@/shared/lib/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({ markSaved: vi.fn() }),
}));
const data = {
  serviceId: "service-1",
  editable: true,
  expectedUpdatedAt: "2026-11-20T10:00:00Z",
  versions: [{ id: "1.21.4", channel: "release", releasedAt: "2024-12-03" }],
  configuration: null,
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.get).mockResolvedValue({ data });
  vi.mocked(api.patch).mockResolvedValue({ data });
});
afterEach(cleanup);
it("requires a chosen version and explicit EULA acceptance before saving", async () => {
  render(<MinecraftConfigurationForm serviceId="service-1" />);
  const version = await screen.findByRole("combobox", {
    name: "services.minecraft.version",
  });
  const save = screen.getByRole("button", {
    name: "common.save",
  }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(
    false,
  );
  fireEvent.change(version, { target: { value: "1.21.4" } });
  expect(save.disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(save);
  await waitFor(() =>
    expect(api.patch).toHaveBeenCalledWith("/services/service-1/minecraft", {
      expectedUpdatedAt: data.expectedUpdatedAt,
      version: "1.21.4",
      hostPort: 25565,
      eulaAccepted: true,
    }),
  );
});
it("uses the administrative endpoint when configuring a managed service", async () => {
  render(<MinecraftConfigurationForm serviceId="service-1" admin />);
  await screen.findByRole("combobox", { name: "services.minecraft.version" });
  expect(api.get).toHaveBeenCalledWith(
    "/admin/services/service-1/minecraft",
    expect.any(Object),
  );
});
it("does not automatically accept EULA for an existing configuration", async () => {
  vi.mocked(api.get).mockResolvedValue({
    data: {
      ...data,
      configuration: {
        version: "1.21.4",
        javaMajor: 21,
        hostPort: 25570,
        eulaAcceptedAt: "2026-11-20T10:00:00Z",
      },
    },
  });
  render(<MinecraftConfigurationForm serviceId="service-1" />);
  await screen.findByRole("combobox", { name: "services.minecraft.version" });
  expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(
    false,
  );
  expect((screen.getByRole("spinbutton") as HTMLInputElement).value).toBe(
    "25570",
  );
});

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
import { MemoryRouter } from "react-router-dom";
import { api } from "@/shared/api/client";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/api/client", () => ({
  api: { get: vi.fn(), patch: vi.fn() },
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({ markSaved: vi.fn() }),
}));
const data = {
  serviceId: "service-1",
  editable: true,
  expectedUpdatedAt: "2026-11-20T10:00:00Z",
  versions: [{ id: "1.21.4", channel: "release", releasedAt: "2024-12-03" }],
  allocatedPort: 25565,
  configuration: null,
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.get).mockResolvedValue({ data });
  vi.mocked(api.patch).mockResolvedValue({ data });
});
afterEach(cleanup);
it("saves an explicit loader version without exposing or changing the allocated port", async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { ...data, engine: "fabric" } });
  vi.mocked(api.patch).mockResolvedValue({
    data: { ...data, engine: "fabric", engineVersion: "0.16.10" },
  });
  render(<MinecraftConfigurationForm serviceId="service-1" />);
  fireEvent.change(
    await screen.findByRole("combobox", { name: "services.minecraft.version" }),
    { target: { value: "1.21.4" } },
  );
  fireEvent.change(
    screen.getByPlaceholderText("services.minecraft.latestCompatible"),
    { target: { value: "0.16.10" } },
  );
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "common.save" }));
  await waitFor(() =>
    expect(api.patch).toHaveBeenCalledWith("/services/service-1/minecraft", {
      expectedUpdatedAt: data.expectedUpdatedAt,
      version: "1.21.4",
      engineVersion: "0.16.10",
      eulaAccepted: true,
    }),
  );
  expect(screen.queryByRole("spinbutton")).toBeNull();
});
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
  expect(screen.queryByRole("spinbutton")).toBeNull();
  expect(
    screen.queryByRole("combobox", { name: "network.addresses.choose" }),
  ).toBeNull();
});
it("requires an administrative allocation instead of falling back to port 25565", async () => {
  vi.mocked(api.get).mockResolvedValue({
    data: { ...data, allocatedPort: null },
  });
  render(<MinecraftConfigurationForm serviceId="service-1" />);
  fireEvent.change(
    await screen.findByRole("combobox", { name: "services.minecraft.version" }),
    { target: { value: "1.21.4" } },
  );
  fireEvent.click(screen.getByRole("checkbox"));
  expect(
    screen
      .getByRole("button", { name: "common.save" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(screen.queryByRole("spinbutton")).toBeNull();
  expect(api.patch).not.toHaveBeenCalled();
});
it("saves software without requesting or submitting hidden network details", async () => {
  vi.mocked(api.get).mockResolvedValue({
    data: {
      serviceId: data.serviceId,
      editable: true,
      expectedUpdatedAt: data.expectedUpdatedAt,
      versions: data.versions,
      networkAllocated: true,
      configuration: null,
    },
  });
  render(<MinecraftConfigurationForm serviceId="service-1" networkManaged />);
  fireEvent.change(
    await screen.findByRole("combobox", { name: "services.minecraft.version" }),
    { target: { value: "1.21.4" } },
  );
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "common.save" }));
  await waitFor(() =>
    expect(api.patch).toHaveBeenCalledWith("/services/service-1/minecraft", {
      expectedUpdatedAt: data.expectedUpdatedAt,
      version: "1.21.4",
      eulaAccepted: true,
    }),
  );
  expect(screen.queryByText("network.ui.missingRequired")).toBeNull();
});
it("directs installed services to the software workflow for version changes", async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { ...data, editable: false } });
  render(
    <MemoryRouter>
      <MinecraftConfigurationForm serviceId="service-1" />
    </MemoryRouter>,
  );
  const link = await screen.findByRole("link", {
    name: "services.software.title",
  });
  expect(link.getAttribute("href")).toBe("/services/service-1/software");
});

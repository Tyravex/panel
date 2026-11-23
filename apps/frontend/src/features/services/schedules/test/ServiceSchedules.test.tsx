// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithUnsavedChanges } from "@/shared/lib/test/renderWithUnsavedChanges";
import { ServiceSchedules } from "../ServiceSchedules";
const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
  toggle: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../schedulesApi", () => ({ schedulesApi: mocks }));
let client: QueryClient;
const schedule = {
  id: "rule-1",
  version: 1,
  name: "Night restart",
  action: "RESTART",
  cadence: "DAILY",
  timezone: "Europe/Warsaw",
  time: "04:00",
  days: [],
  enabled: true,
  at: null,
  stopForBackup: false,
  resumeAfterBackup: false,
  nextRunAt: "2026-11-19T03:00:00Z",
};
beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  mocks.list.mockResolvedValue({ schedules: [schedule], runs: [], limit: 20 });
  mocks.save.mockResolvedValue({});
  mocks.remove.mockResolvedValue({});
  mocks.toggle.mockResolvedValue({});
});
afterEach(() => {
  cleanup();
  client.clear();
});
const render = () =>
  renderWithUnsavedChanges(
    <QueryClientProvider client={client}>
      <ServiceSchedules serviceId="service-1" />
    </QueryClientProvider>,
  );
describe("Service schedules", () => {
  it("shows existing rules and requires confirmation before deletion", async () => {
    render();
    await screen.findByText("Night restart");
    fireEvent.click(
      screen.getByRole("button", {
        name: "services.schedules.remove Night restart",
      }),
    );
    expect(mocks.remove).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "services.schedules.remove",
      }),
    );
    await waitFor(() =>
      expect(mocks.remove).toHaveBeenCalledWith("service-1", schedule),
    );
  });
  it("keeps automatic service stopping opt-in when creating a backup rule", async () => {
    render();
    await screen.findByText("Night restart");
    fireEvent.click(
      screen.getByRole("button", { name: "services.schedules.create" }),
    );
    fireEvent.change(screen.getByLabelText("services.schedules.action"), {
      target: { value: "BACKUP" },
    });
    const stop = screen.getByLabelText(
      "services.schedules.stopForBackup",
    ) as HTMLInputElement;
    const resume = screen.getByLabelText(
      "services.schedules.resumeAfterBackup",
    ) as HTMLInputElement;
    expect(stop.checked).toBe(false);
    expect(resume.checked).toBe(false);
    expect(resume.disabled).toBe(true);
    fireEvent.click(stop);
    fireEvent.click(resume);
    fireEvent.change(screen.getByLabelText("services.schedules.timezone"), {
      target: { value: "Europe/Warsaw" },
    });
    fireEvent.change(screen.getByLabelText("services.schedules.name"), {
      target: { value: "Backup" },
    });
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith(
        "service-1",
        expect.objectContaining({
          action: "BACKUP",
          stopForBackup: true,
          resumeAfterBackup: true,
        }),
        undefined,
      ),
    );
  });
});

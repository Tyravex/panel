// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PluginUpdateAction } from "../PluginUpdateAction";
import { pluginsApi } from "../../api/pluginsApi";
import type { PluginRecord } from "../../api/pluginsApi";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (
    selector: (state: {
      user: { id?: number; permissions: string[] };
    }) => unknown,
  ) => selector({ user: { permissions: ["plugin:read", "plugin:manage"] } }),
}));
vi.mock("../../api/pluginsApi", () => ({
  pluginsApi: { previewUpdate: vi.fn(), updatePackage: vi.fn() },
}));
const plugin = {
  id: "example",
  type: "LANGUAGE",
  version: "1.0.0",
  status: "DISABLED",
} as PluginRecord;
beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(cleanup);
it("previews the ZIP, confirms the version, and refreshes the page only after closing success", async () => {
  const preview = {
    id: "example",
    installedVersion: "1.0.0",
    availableVersion: "1.1.0",
    expectedUpdatedAt: "revision",
    sha256: "hash",
  };
  vi.mocked(pluginsApi.previewUpdate).mockResolvedValue(preview);
  vi.mocked(pluginsApi.updatePackage).mockResolvedValue({
    id: "example",
    version: "1.1.0",
    previousVersion: "1.0.0",
    status: "DISABLED",
  });
  const updated = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PluginUpdateAction plugin={plugin} onUpdated={updated} />
    </QueryClientProvider>,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "adminPlugins.update.action" }),
  );
  expect(screen.getByRole("dialog")).toBeTruthy();
  const file = new File(["ZIP"], "update.zip", { type: "application/zip" });
  fireEvent.change(screen.getByLabelText("adminPlugins.update.package"), {
    target: { files: [file] },
  });
  await screen.findByRole("button", { name: "adminPlugins.update.confirm" });
  expect(pluginsApi.updatePackage).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "adminPlugins.update.confirm" }),
  );
  await waitFor(() =>
    expect(pluginsApi.updatePackage).toHaveBeenCalledWith(
      "example",
      file,
      preview,
    ),
  );
  await screen.findByText("adminPlugins.update.success");
  expect(updated).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "common.close" }));
  expect(updated).toHaveBeenCalledTimes(1);
});

// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DEFAULT_CONFIGURATION } from "@shared/types";
import { ConfigurationHistory } from "../components/ConfigurationHistory";
import { configurationApi } from "../api/configuration.api";
vi.mock("../api/configuration.api", () => ({
  configurationApi: { history: vi.fn() },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("compares history with saved settings and never restores or saves during comparison", async () => {
  const historical = {
    ...DEFAULT_CONFIGURATION.security,
    loginIpLimit: 25,
    requireAdminMfa: false,
  };
  vi.mocked(configurationApi.history).mockResolvedValue([
    {
      id: "history-one",
      section: "security",
      version: 1,
      value: historical,
      actorName: "Owner",
      createdAt: "2026-01-01T10:00:00Z",
    },
  ]);
  const restore = vi.fn(),
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <ConfigurationHistory
        section="security"
        sessionKey="7:0"
        canManage
        current={{
          section: "security",
          value: {
            ...DEFAULT_CONFIGURATION.security,
            loginIpLimit: 40,
            requireAdminMfa: true,
          },
          version: 2,
          updatedAt: null,
        }}
        fields={["loginIpLimit"]}
        onRestore={restore}
      />
    </QueryClientProvider>,
  );
  expect(configurationApi.history).not.toHaveBeenCalled();
  const details = view.container.querySelector("details")!;
  details.open = true;
  fireEvent(details, new Event("toggle"));
  fireEvent.click(
    await screen.findByRole("button", {
      name: "adminSettings.workspace.compareCurrent",
    }),
  );
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText("25")).toBeTruthy();
  expect(within(dialog).getByText("40")).toBeTruthy();
  expect(
    within(dialog).queryByText(
      "adminSettings.configuration.fields.requireAdminMfa",
    ),
  ).toBeNull();
  expect(restore).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole("button", { name: "common.close" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  fireEvent.click(
    screen.getByRole("button", {
      name: "adminSettings.configuration.restoreDraft",
    }),
  );
  expect(restore).toHaveBeenCalledWith(historical);
  client.clear();
});

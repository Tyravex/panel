// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { ServiceDescriptionEditor } from "../ServiceDescriptionEditor";
import { serviceDashboardApi } from "../../dashboard/api/serviceDashboard.api";
vi.mock("../../dashboard/api/serviceDashboard.api", () => ({
  serviceDashboardApi: { description: vi.fn() },
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { id: 7 } }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({
    markSaved: vi.fn(),
    requestAction: (action: () => void) => action(),
  }),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("edits an installed service description and updates the cached dashboard card immediately", async () => {
  const client = new QueryClient(),
    updatedAt = "2026-11-26T12:00:00.001Z";
  client.setQueryData(
    ["user-services", 7],
    [
      {
        id: "service-1",
        description: "Old",
        updatedAt: "2026-11-26T12:00:00.000Z",
      },
    ],
  );
  vi.mocked(serviceDashboardApi.description).mockResolvedValue({
    id: "service-1",
    description: "New description",
    updatedAt,
  });
  const onSaved = vi.fn();
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <ServiceDescriptionEditor
          service={{
            id: "service-1",
            description: "Old",
            updatedAt: "2026-11-26T12:00:00.000Z",
          }}
          onSaved={onSaved}
        />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "services.description.edit" }),
  );
  fireEvent.change(
    screen.getByRole("textbox", { name: "services.description.label" }),
    { target: { value: "New description" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "common.save" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(serviceDashboardApi.description).toHaveBeenCalledWith("service-1", {
    description: "New description",
    expectedUpdatedAt: "2026-11-26T12:00:00.000Z",
  });
  expect(client.getQueryData(["user-services", 7])).toEqual([
    { id: "service-1", description: "New description", updatedAt },
  ]);
});

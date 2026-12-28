// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { CredentialManager } from "../CredentialManager";
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  delete: vi.fn(),
  markSaved: vi.fn(),
}));
vi.mock("@/shared/api/client", () => ({ api: mocks }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({
    markSaved: mocks.markSaved,
    requestAction: (action: () => void) => action(),
  }),
}));
beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ user: { id: 42 } as never, sessionVersion: 1 });
  mocks.get.mockImplementation((path: string) =>
    Promise.resolve({
      data: path.endsWith("/mfa")
        ? { enabled: false }
        : path.endsWith("/services")
          ? [
              {
                id: "one",
                name: "Read-only service",
                permissions: ["service:view"],
              },
            ]
          : { available: true, items: [] },
    }),
  );
  mocks.post.mockResolvedValue({
    data: { id: "fixture", token: "tyx_fixture-secret-once" },
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
async function open() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <CredentialManager kind="api" />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole<HTMLButtonElement>("button", {
        name: "profile.account.newKey",
      }).disabled,
    ).toBe(false),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "profile.account.newKey" }),
  );
  await screen.findByLabelText("Read-only service");
  fireEvent.change(screen.getByLabelText("profile.account.keyLabel"), {
    target: { value: "Integration" },
  });
  fireEvent.change(screen.getByLabelText("profile.security.password"), {
    target: { value: "current-password" },
  });
}
it("requires explicit service selection and shows the returned secret only until acknowledged", async () => {
  await open();
  const create = screen.getByRole<HTMLButtonElement>("button", {
    name: "profile.account.createKey",
  });
  expect(create.disabled).toBe(true);
  fireEvent.click(screen.getByLabelText("Read-only service"));
  expect(create.disabled).toBe(false);
  fireEvent.submit(create.closest("form")!);
  expect(await screen.findByText("tyx_fixture-secret-once")).toBeTruthy();
  expect(mocks.post).toHaveBeenCalledWith(
    "/user/security/credentials/api-keys",
    expect.objectContaining({
      serviceIds: ["one"],
      scopes: ["services:read"],
      label: "Integration",
    }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "profile.account.tokenSaved" }),
  );
  expect(screen.queryByText("tyx_fixture-secret-once")).toBeNull();
});
it("blocks creation when an added scope exceeds the selected service permissions", async () => {
  await open();
  fireEvent.click(screen.getByLabelText("Read-only service"));
  fireEvent.click(screen.getByLabelText("profile.account.scopesLabels.start"));
  const create = screen.getByRole<HTMLButtonElement>("button", {
    name: "profile.account.createKey",
  });
  expect(create.disabled).toBe(true);
  fireEvent.submit(create.closest("form")!);
  expect(mocks.post).not.toHaveBeenCalled();
});

it("keeps an explicitly selected expiry when the form is closed and reopened", async () => {
  await open();
  const customExpiry = "2027-01-03T10:30";
  fireEvent.change(screen.getByLabelText("profile.account.expiresAt"), {
    target: { value: customExpiry },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "profile.account.newKey" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "profile.account.newKey" }),
  );
  expect(
    screen.getByLabelText<HTMLInputElement>("profile.account.expiresAt").value,
  ).toBe(customExpiry);
});

it("refreshes the untouched default expiry when opening a form left idle for a day", async () => {
  await open();
  const initial = screen.getByLabelText<HTMLInputElement>(
    "profile.account.expiresAt",
  ).value;
  const tomorrow = Date.now() + 86400000;
  vi.spyOn(Date, "now").mockReturnValue(tomorrow);
  fireEvent.click(
    screen.getByRole("button", { name: "profile.account.newKey" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "profile.account.newKey" }),
  );
  expect(
    screen.getByLabelText<HTMLInputElement>("profile.account.expiresAt").value,
  ).not.toBe(initial);
});

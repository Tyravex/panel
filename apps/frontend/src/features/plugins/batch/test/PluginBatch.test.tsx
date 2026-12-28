// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import { createInstance } from "i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { SessionUser } from "@/shared/session/model/types";
import { PluginBatchProvider } from "../PluginBatchProvider";
import { PluginBatchCheckbox } from "../PluginBatchCheckbox";
import { PluginBatchToolbar } from "../PluginBatchToolbar";
import { PluginBatchDialog } from "../components/PluginBatchDialog";
import type { PluginBatchTarget } from "../model/types";
import {
  batchTargetState,
  mutateBatchTarget,
  prepareBatchTarget,
} from "../api/batchOperations";
import en from "../../i18n/en.json";

vi.mock("../../native/refreshNativePluginAccess", () => ({
  refreshNativePluginAccess: vi.fn(),
}));
vi.mock("../../updates/usePluginUpdated", () => ({
  usePluginUpdated: () => vi.fn(),
}));
vi.mock("../api/batchOperations", async (original) => ({
  ...(await original<typeof import("../api/batchOperations")>()),
  batchTargetState: vi.fn(),
  mutateBatchTarget: vi.fn(),
  prepareBatchTarget: vi.fn(),
}));
const target = (
  id: string,
  action: "install" | "update" = "install",
): PluginBatchTarget => ({
  id,
  name: id,
  version: "2.0.0",
  source: "Official",
  action,
  runtime: "native",
});
let client: QueryClient;
const instance = createInstance();
await instance.init({
  lng: "en",
  fallbackLng: "en",
  resources: { en: { "plugin-management": en } },
  initAsync: false,
});
function Host({
  targets,
  installed = false,
}: {
  targets: PluginBatchTarget[];
  installed?: boolean;
}) {
  return (
    <I18nextProvider i18n={instance}>
      <QueryClientProvider client={client}>
        <PluginBatchProvider targets={targets}>
          <PluginBatchToolbar />
          {targets.map((item) => (
            <PluginBatchCheckbox
              key={item.id}
              id={item.id}
              action={installed ? "update" : undefined}
              hideUnavailable={installed}
            />
          ))}
        </PluginBatchProvider>
      </QueryClientProvider>
    </I18nextProvider>
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  useAuthStore.setState({
    user: {
      id: 1,
      permissions: ["plugin:read", "plugin:manage"],
    } as SessionUser,
    sessionVersion: 1,
  });
  vi.mocked(prepareBatchTarget).mockImplementation(async (item) => ({
    target: item,
    status: "pending",
  }));
  vi.mocked(batchTargetState).mockResolvedValue(undefined);
  vi.mocked(mutateBatchTarget).mockResolvedValue({ version: "2.0.0" });
});
afterEach(() => {
  cleanup();
  client.clear();
});
describe("batch controls", () => {
  it("shows installed-item selection only after an eligible update becomes available", () => {
    const view = render(<Host targets={[]} installed />);
    expect(
      screen.queryByRole("button", { name: en.batchSelectAll }),
    ).toBeNull();
    view.rerender(
      <Host
        targets={[target("First"), target("Second", "update")]}
        installed
      />,
    );
    expect(
      screen.queryByRole("checkbox", { name: `${en.batchSelect}: First` }),
    ).toBeNull();
    expect(
      screen.getByRole("checkbox", { name: `${en.batchSelect}: Second` }),
    ).toBeTruthy();
    view.rerender(<Host targets={[target("Second", "update")]} installed />);
    expect(
      screen.queryByRole("button", { name: `${en.batchInstall} (0)` }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(
      (
        screen.getByRole("button", {
          name: `${en.batchUpdate} (1)`,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    view.rerender(<Host targets={[]} installed />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(
      screen.queryByRole("button", { name: `${en.batchUpdate} (0)` }),
    ).toBeNull();
  });
  it("keeps installs and updates separate and displays the exact selection in one confirmation", async () => {
    render(<Host targets={[target("First"), target("Second", "update")]} />);
    fireEvent.click(screen.getByRole("button", { name: en.batchSelectAll }));
    expect(
      screen.getByRole("button", { name: `${en.batchInstall} (1)` }),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: `${en.batchInstall} (1)` }),
    );
    const dialog = await screen.findByRole("dialog");
    await waitFor(() =>
      expect(
        (
          within(dialog).getByRole("button", {
            name: en.batchConfirm,
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    expect(dialog.textContent).toContain("First");
    expect(dialog.textContent).not.toContain("Second");
    expect(dialog.textContent).toContain(en.batchInstallHelp);
    expect(mutateBatchTarget).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole("button", { name: en.batchConfirm }),
    );
    await waitFor(() =>
      expect(dialog.textContent).toContain(en.batchStatus_succeeded),
    );
    expect(mutateBatchTarget).toHaveBeenCalledTimes(1);
  });
  it("drops a selection when catalog version changes instead of silently confirming a new version", () => {
    const view = render(<Host targets={[target("First")]} />);
    fireEvent.click(screen.getByRole("checkbox"));
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(
      true,
    );
    view.rerender(
      <Host targets={[{ ...target("First"), version: "3.0.0" }]} />,
    );
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(
      false,
    );
    expect(
      (
        screen.getByRole("button", {
          name: `${en.batchInstall} (0)`,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });
  it("limits selection to 20 items and does not show controls to read-only administrators", () => {
    const view = render(
      <Host
        targets={Array.from({ length: 21 }, (_, index) =>
          target(`Plugin ${index}`),
        )}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: en.batchSelectAll }));
    expect(
      screen
        .getAllByRole("checkbox")
        .filter((item) => (item as HTMLInputElement).checked),
    ).toHaveLength(20);
    cleanup();
    useAuthStore.setState({
      user: { id: 1, permissions: ["plugin:read"] } as SessionUser,
    });
    view.unmount();
    render(<Host targets={[target("First")]} />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(
      screen.queryByRole("button", { name: en.batchSelectAll }),
    ).toBeNull();
  });
});
describe("batch progress dialog", () => {
  const showDialog = (permitted = () => true) =>
    render(
      <I18nextProvider i18n={instance}>
        <PluginBatchDialog
          targets={[target("First"), target("Second")]}
          permitted={permitted}
          onBusy={vi.fn()}
          onChanged={async () => {}}
          onClose={vi.fn()}
        />
      </I18nextProvider>,
    );
  it("allows closing a pending preflight without installing anything", async () => {
    vi.mocked(prepareBatchTarget).mockImplementationOnce(
      (_target, signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener(
            "abort",
            () => reject(new Error("aborted")),
            { once: true },
          );
        }),
    );
    const close = vi.fn();
    const view = render(
      <I18nextProvider i18n={instance}>
        <PluginBatchDialog
          targets={[target("First")]}
          permitted={() => true}
          onBusy={vi.fn()}
          onChanged={async () => {}}
          onClose={close}
        />
      </I18nextProvider>,
    );
    const closeButton = screen.getByRole("button", { name: en.batchClose });
    expect((closeButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(closeButton);
    expect(close).toHaveBeenCalledOnce();
    view.unmount();
    expect(mutateBatchTarget).not.toHaveBeenCalled();
  });
  it.each([401, 403])(
    "stops preflight requests after HTTP %s",
    async (status) => {
      vi.mocked(prepareBatchTarget).mockRejectedValueOnce({
        isAxiosError: true,
        response: { status, data: {} },
      });
      showDialog();
      await waitFor(() =>
        expect(screen.getByRole("dialog").textContent).toContain(
          en.batchStatus_failed,
        ),
      );
      expect(prepareBatchTarget).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("dialog").textContent).toContain(
        en.batchStatus_cancelled,
      );
      expect(mutateBatchTarget).not.toHaveBeenCalled();
    },
  );
  it("retries a definite failure without replaying successful items", async () => {
    vi.mocked(mutateBatchTarget).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 409, data: { message: "PLUGIN_UPDATE_CONFLICT" } },
    });
    showDialog();
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: en.batchConfirm,
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: en.batchConfirm }));
    await screen.findByRole("button", { name: en.batchRetry });
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: en.batchRetry,
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: en.batchRetry }));
    await waitFor(() => expect(mutateBatchTarget).toHaveBeenCalledTimes(3));
    expect(
      vi.mocked(mutateBatchTarget).mock.calls.map(([row]) => row.target.id),
    ).toEqual(["First", "Second", "First"]);
  });
  it("offers read-only reconciliation after a lost response and never retries that mutation", async () => {
    vi.mocked(mutateBatchTarget).mockRejectedValueOnce({ isAxiosError: true });
    showDialog();
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: en.batchConfirm,
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: en.batchConfirm }));
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: en.batchReconcile,
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    expect(screen.queryByRole("button", { name: en.batchRetry })).toBeNull();
    vi.mocked(batchTargetState).mockResolvedValue({
      version: "2.0.0",
      status: "DISABLED",
    });
    fireEvent.click(screen.getByRole("button", { name: en.batchReconcile }));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: en.batchReconcile }),
      ).toBeNull(),
    );
    expect(mutateBatchTarget).toHaveBeenCalledTimes(2);
  });
  it("stops the remaining queue after permissions are revoked during a request", async () => {
    let active = true;
    vi.mocked(mutateBatchTarget).mockImplementationOnce(async () => {
      active = false;
      return { version: "2.0.0" };
    });
    showDialog(() => active);
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: en.batchConfirm,
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: en.batchConfirm }));
    await waitFor(() =>
      expect(screen.getByRole("dialog").textContent).toContain(
        en.batchStatus_cancelled,
      ),
    );
    expect(mutateBatchTarget).toHaveBeenCalledTimes(1);
  });
  it("can repeat failed preflight reads without starting an installation before confirmation", async () => {
    vi.mocked(prepareBatchTarget).mockRejectedValueOnce(
      new Error("request failed"),
    );
    showDialog();
    const retry = await screen.findByRole("button", {
      name: en.batchRetryChecks,
    });
    await waitFor(() =>
      expect((retry as HTMLButtonElement).disabled).toBe(false),
    );
    fireEvent.click(retry);
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: en.batchRetryChecks }),
      ).toBeNull(),
    );
    expect(mutateBatchTarget).not.toHaveBeenCalled();
    expect(
      (
        screen.getByRole("button", {
          name: en.batchConfirm,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });
  it("stops reconciliation after the current read without repeating uncertain mutations", async () => {
    vi.mocked(mutateBatchTarget).mockRejectedValue({ isAxiosError: true });
    showDialog();
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: en.batchConfirm,
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: en.batchConfirm }));
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: en.batchReconcile,
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    let finish!: (value: undefined) => void;
    vi.mocked(batchTargetState).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    fireEvent.click(screen.getByRole("button", { name: en.batchReconcile }));
    await screen.findByRole("button", { name: en.batchStop });
    fireEvent.click(screen.getByRole("button", { name: en.batchStop }));
    finish(undefined);
    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: en.batchReconcile,
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    expect(batchTargetState).toHaveBeenCalledTimes(3);
    expect(mutateBatchTarget).toHaveBeenCalledTimes(2);
  });
});

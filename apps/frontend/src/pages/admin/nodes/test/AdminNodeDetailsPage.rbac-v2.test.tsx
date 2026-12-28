import { renderWithUnsavedChanges } from "@/app/test/renderWithUnsavedChanges";
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { AdminNodeDetailsPage } from "../AdminNodeDetailsPage";

const mocks = vi.hoisted(() => ({
  tab: "settings",
  setParams: vi.fn(),
  permissions: [] as string[],
  getNode: vi.fn(),
  update: vi.fn(),
  regions: vi.fn(),
  locations: vi.fn(),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { permissions: mocks.permissions } }),
}));
vi.mock("react-i18next", () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t, i18n: { resolvedLanguage: "en" } }) };
});
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router-dom")>()),
  useNavigate: () => vi.fn(),
  useParams: () => ({ id: "node-1" }),
  useSearchParams: () => [
    new URLSearchParams("tab=" + mocks.tab),
    mocks.setParams,
  ],
}));
vi.mock("@/features/nodes/api/nodesApi", () => ({
  nodesApi: { getById: mocks.getNode, update: mocks.update },
}));
vi.mock("@/features/regions/api/regionsApi", () => ({
  regionsApi: { list: mocks.regions },
}));
vi.mock("@/features/locations/api/locationsApi", () => ({
  locationsApi: { list: mocks.locations },
}));
vi.mock("@/features/nodes/services/NodeServices", () => ({
  NodeServices: () => <div>Assigned services panel</div>,
}));
afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  mocks.tab = "settings";
  mocks.permissions = ["node:read"];
  mocks.getNode.mockResolvedValue({
    id: "node-1",
    name: "Example node",
    status: "ONLINE",
    regionId: "region-1",
    locationId: "location-1",
    manualAllocationEnabled: true,
    automaticAllocationEnabled: false,
  });
  mocks.update.mockResolvedValue(undefined);
});

describe("Node details RBAC v2", () => {
  it("opens the services tab selected in the URL", async () => {
    mocks.tab = "services";
    renderWithUnsavedChanges(<AdminNodeDetailsPage />);
    expect(await screen.findByText("Assigned services panel")).toBeTruthy();
    expect(
      screen.queryByRole("textbox", { name: "adminNodes.details.name" }),
    ).toBeNull();
  });

  it("asks before discarding node edits when switching tabs, then updates the URL", async () => {
    mocks.permissions = ["node:read", "node:manage"];
    renderWithUnsavedChanges(<AdminNodeDetailsPage />);
    const input = await screen.findByRole("textbox", {
      name: "adminNodes.details.name",
    });
    fireEvent.change(input, { target: { value: "Unsaved node" } });
    fireEvent.click(
      screen.getByRole("button", { name: "adminNodes.tabs.services" }),
    );
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(mocks.setParams).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "common.unsaved.discard" }),
    );
    expect(mocks.setParams.mock.calls[0][0].get("tab")).toBe("services");
    expect((input as HTMLInputElement).value).toBe("Example node");
  });
  it("loads without region permissions and prevents saves for readers", async () => {
    renderWithUnsavedChanges(<AdminNodeDetailsPage />);
    const input = await screen.findByRole("textbox", {
      name: "adminNodes.details.name",
    });
    expect((input.closest("fieldset") as HTMLFieldSetElement).disabled).toBe(
      true,
    );
    expect(mocks.regions).not.toHaveBeenCalled();
    expect(mocks.locations).not.toHaveBeenCalled();
    fireEvent.submit(input.closest("form")!);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("updates permitted settings without overwriting inaccessible assignments", async () => {
    mocks.permissions = ["node:read", "node:manage"];
    renderWithUnsavedChanges(<AdminNodeDetailsPage />);
    const input = await screen.findByRole("textbox", {
      name: "adminNodes.details.name",
    });
    fireEvent.change(input, { target: { value: "Renamed node" } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith("node-1", {
        name: "Renamed node",
        manualAllocationEnabled: true,
        automaticAllocationEnabled: false,
      }),
    );
    expect(mocks.regions).not.toHaveBeenCalled();
    expect(mocks.locations).not.toHaveBeenCalled();
  });

  it("protects refresh and stops warning when changes are reverted", async () => {
    mocks.permissions = ["node:read", "node:manage"];
    renderWithUnsavedChanges(<AdminNodeDetailsPage />);
    const input = await screen.findByRole("textbox", {
      name: "adminNodes.details.name",
    });
    fireEvent.change(input, { target: { value: "Unsaved node" } });
    fireEvent.click(
      screen.getByRole("button", { name: "adminNodes.details.refresh" }),
    );
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(mocks.getNode).toHaveBeenCalledTimes(1);
    fireEvent.click(
      screen.getByRole("button", { name: "common.unsaved.discard" }),
    );
    await waitFor(() => expect(mocks.getNode).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(
        (
          screen.getByRole("textbox", {
            name: "adminNodes.details.name",
          }) as HTMLInputElement
        ).value,
      ).toBe("Example node"),
    );
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});

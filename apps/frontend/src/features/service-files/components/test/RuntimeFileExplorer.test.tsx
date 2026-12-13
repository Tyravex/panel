// @vitest-environment jsdom
import { ServiceAccessContext } from "@/features/services/access/ServiceAccessContext";
import { renderWithUnsavedChanges } from "@/shared/lib/test/renderWithUnsavedChanges";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RuntimeFileExplorer } from "../RuntimeFileExplorer";

const mocks = vi.hoisted(() => ({
  command: vi.fn(),
  upload: vi.fn(),
  download: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/features/services/workspace/api/workspaceApi", () => ({
  workspaceCommand: mocks.command,
  uploadRuntimeFile: mocks.upload,
  downloadRuntimeFile: mocks.download,
}));
const entry = {
  name: "app.js",
  path: "/app.js",
  kind: "file",
  bytes: 42,
  modified: "2026-11-18T00:00:00Z",
  revision: "42:123",
  symlink: false,
};
let client: QueryClient;
beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  mocks.command.mockImplementation(async (_id, operation) =>
    operation === "files.list" ? { entries: [entry] } : {},
  );
});
afterEach(() => {
  cleanup();
  client.clear();
});
const render = () =>
  renderWithUnsavedChanges(
    <QueryClientProvider client={client}>
      <RuntimeFileExplorer serviceId="service-1" />
    </QueryClientProvider>,
  );

describe("Actual service files", () => {
  it("keeps files readable while disabling writes and uploads for an observer", async () => {
    renderWithUnsavedChanges(
      <QueryClientProvider client={client}>
        <ServiceAccessContext.Provider
          value={{
            id: "service-1",
            name: "Shared",
            access: {
              serviceId: "service-1",
              ownerId: 1,
              isOwner: false,
              permissions: ["service:view", "service:files:read"],
            },
          }}
        >
          <RuntimeFileExplorer serviceId="service-1" />
        </ServiceAccessContext.Provider>
      </QueryClientProvider>,
    );
    await screen.findByRole("link", { name: "app.js" });
    const remove = screen.getByRole("button", {
      name: "services.live.remove app.js",
    });
    expect(remove.hasAttribute("disabled")).toBe(true);
    expect(
      screen
        .getByRole("button", { name: "services.live.rename app.js" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen
        .getByRole("button", { name: "services.live.upload" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen
        .getByRole("button", { name: "services.live.download app.js" })
        .hasAttribute("disabled"),
    ).toBe(false);
    fireEvent.click(remove);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(
      mocks.command.mock.calls.every(([, operation]) =>
        ["files.list", "files.tree"].includes(operation),
      ),
    ).toBe(true);
    expect(mocks.upload).not.toHaveBeenCalled();
  });
  it("opens the separate editor route using the returned service path", async () => {
    render();
    const link = await screen.findByRole("link", { name: "app.js" });
    expect(link.getAttribute("href")).toBe(
      "/services/service-1/files/edit?path=%2Fapp.js",
    );
    expect(screen.queryByText("server.properties")).toBeNull();
  });
  it("requires confirmation and sends the observed revision when deleting", async () => {
    render();
    await screen.findByText("app.js");
    fireEvent.click(
      screen.getByRole("button", { name: "services.live.remove app.js" }),
    );
    expect(mocks.command).not.toHaveBeenCalledWith(
      "service-1",
      "files.remove",
      expect.anything(),
    );
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "services.live.remove",
      }),
    );
    await waitFor(() =>
      expect(mocks.command).toHaveBeenCalledWith("service-1", "files.remove", {
        path: "/app.js",
        expectedRevision: "42:123",
      }),
    );
  });
  it("keeps a failed mutation visible and does not pretend to remove the file", async () => {
    mocks.command.mockImplementation(async (_id, operation) => {
      if (operation === "files.remove")
        throw new Error("FILE_REVISION_CHANGED");
      return { entries: [entry] };
    });
    render();
    await screen.findByText("app.js");
    fireEvent.click(
      screen.getByRole("button", { name: "services.live.remove app.js" }),
    );
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "services.live.remove",
      }),
    );
    await waitFor(() =>
      expect(screen.getAllByRole("alert").length).toBeGreaterThan(0),
    );
    expect(screen.getByRole("link", { name: "app.js" })).toBeTruthy();
  });
  it("moves a dragged file to a folder using the observed revision", async () => {
    const folder = {
      ...entry,
      name: "config",
      path: "/config",
      kind: "folder",
    };
    mocks.command.mockImplementation(async (_id, operation) =>
      operation === "files.list" ? { entries: [folder, entry] } : {},
    );
    render();
    await screen.findByRole("link", { name: "app.js" });
    const data = new Map<string, string>();
    const dataTransfer = {
      types: ["application/x-tyravex-runtime-files"],
      setData: (key: string, value: string) => data.set(key, value),
      getData: (key: string) => data.get(key) ?? "",
      effectAllowed: "",
      dropEffect: "",
    };
    fireEvent.dragStart(
      screen.getByRole("link", { name: "app.js" }).closest("tr")!,
      { dataTransfer },
    );
    fireEvent.dragOver(
      screen.getByRole("button", { name: "config" }).closest("tr")!,
      { dataTransfer },
    );
    fireEvent.drop(
      screen.getByRole("button", { name: "config" }).closest("tr")!,
      { dataTransfer },
    );
    await waitFor(() =>
      expect(mocks.command).toHaveBeenCalledWith("service-1", "files.rename", {
        path: "/app.js",
        target: "/config/app.js",
        expectedRevision: "42:123",
      }),
    );
  });
  it("does not report completion until the agent acknowledges an upload", async () => {
    let finish!: (value: unknown) => void;
    mocks.upload.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    render();
    await screen.findByRole("link", { name: "app.js" });
    const file = new File(["bot"], "new.js", { type: "text/javascript" });
    fireEvent.change(
      screen.getByLabelText("services.live.upload", { selector: "input" }),
      { target: { files: [file] } },
    );
    await waitFor(() => expect(mocks.upload).toHaveBeenCalled());
    expect(screen.queryByText("services.filesV2.completed")).toBeNull();
    finish({});
    await waitFor(() =>
      expect(screen.getByText("services.filesV2.completed")).toBeTruthy(),
    );
  });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithUnsavedChanges } from "@/shared/lib/test/renderWithUnsavedChanges";
import { MinecraftPresentation } from "../presentation/MinecraftPresentation";
const mocks = vi.hoisted(() => ({
  write: vi.fn(),
  get: vi.fn(),
  read: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { name?: string }) =>
      options?.name ? `${key} ${options.name}` : key,
  }),
}));
vi.mock("../hooks/useMinecraftTools", () => ({ useMinecraftRead: mocks.read }));
vi.mock("../hooks/useMinecraftAction", () => ({
  useMinecraftAction: () => ({ mutateAsync: mocks.write, isPending: false }),
}));
vi.mock("../configuration/MinecraftConfiguration", () => ({
  MinecraftConfiguration: () => null,
}));
vi.mock("../components/MinecraftActionFeedback", () => ({
  MinecraftActionFeedback: () => null,
}));
vi.mock("@/shared/api/client", () => ({
  api: { get: mocks.get, defaults: { baseURL: "http://panel.test" } },
}));
vi.mock("@/features/artwork/hooks/useServiceArtwork", () => ({
  useServiceArtwork: () => ({
    data: {
      choices: [
        { id: "default", name: "Grass", iconAssetId: "grass", isEnabled: true },
        {
          id: "variant",
          name: "Creeper",
          iconAssetId: "creeper",
          isEnabled: true,
        },
        {
          id: "duplicate",
          name: "Duplicate",
          iconAssetId: "creeper",
          isEnabled: true,
        },
        {
          id: "disabled",
          name: "Disabled",
          iconAssetId: "hidden",
          isEnabled: false,
        },
      ],
    },
  }),
}));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockReturnValue({
    data: { contentBase64: "", revision: "original-revision" },
  });
  mocks.get.mockResolvedValue({
    data: new Blob(["verified asset"], { type: "image/webp" }),
  });
  mocks.write.mockResolvedValue({});
});
afterEach(cleanup);
function show(stopped = true) {
  return renderWithUnsavedChanges(
    <MinecraftPresentation
      id="service"
      admin={false}
      canManage
      stopped={stopped}
    />,
  );
}
it("previews a distinct enabled gallery icon and writes it only after Apply", async () => {
  show();
  expect(
    screen.queryByRole("button", { name: /Duplicate|Disabled/ }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Creeper/ }));
  await waitFor(() =>
    expect(
      screen
        .getByRole("button", { name: "services.minecraftTools.applyIcon" })
        .hasAttribute("disabled"),
    ).toBe(false),
  );
  expect(mocks.get).toHaveBeenCalledWith(
    "/artwork/assets/creeper",
    expect.objectContaining({ responseType: "blob" }),
  );
  expect(mocks.write).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "services.minecraftTools.applyIcon" }),
  );
  await waitFor(() =>
    expect(mocks.write).toHaveBeenCalledWith({
      operation: "icon.save",
      input: {
        revision: "original-revision",
        contentBase64: btoa("verified asset"),
      },
    }),
  );
});
it("does not write an icon while the server is running", async () => {
  show(false);
  fireEvent.click(screen.getByRole("button", { name: /Grass/ }));
  await waitFor(() => expect(mocks.get).toHaveBeenCalledOnce());
  expect(
    screen
      .getByRole("button", { name: "services.minecraftTools.applyIcon" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(mocks.write).not.toHaveBeenCalled();
});
it("reports gallery download failure without writing or removing a server icon", async () => {
  mocks.get.mockRejectedValue(new Error("offline"));
  show();
  fireEvent.click(screen.getByRole("button", { name: /Grass/ }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(mocks.write).not.toHaveBeenCalled();
});
it("does not carry an unsaved icon into another service", async () => {
  function Harness() {
    const [id, setId] = useState("first");
    return (
      <>
        <button type="button" onClick={() => setId("second")}>
          Change service
        </button>
        <MinecraftPresentation id={id} admin={false} canManage stopped />
      </>
    );
  }
  renderWithUnsavedChanges(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: /Grass/ }));
  await waitFor(() =>
    expect(
      screen
        .getByRole("button", { name: "services.minecraftTools.applyIcon" })
        .hasAttribute("disabled"),
    ).toBe(false),
  );
  fireEvent.click(screen.getByText("Change service"));
  expect(
    screen
      .getByRole("button", { name: "services.minecraftTools.applyIcon" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(mocks.write).not.toHaveBeenCalled();
});

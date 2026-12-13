// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FileTransferWidget } from "../FileTransferWidget";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);

it("keeps manual collapse during updates and expands on reopening", () => {
  const view = render(<FileTransferWidget open transfers={[]} />);
  fireEvent.click(
    screen.getByRole("button", { name: "servers.uploads.collapse" }),
  );
  expect(screen.queryByText("servers.uploads.empty")).toBeNull();
  view.rerender(<FileTransferWidget open transfers={[]} />);
  expect(screen.queryByText("servers.uploads.empty")).toBeNull();
  view.rerender(<FileTransferWidget open={false} transfers={[]} />);
  view.rerender(<FileTransferWidget open transfers={[]} />);
  expect(screen.getByText("servers.uploads.empty")).toBeTruthy();
});

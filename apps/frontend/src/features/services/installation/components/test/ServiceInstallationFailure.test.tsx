// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { InstallationFailureMessage } from "../ServiceInstallationFailure";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(cleanup);
it("renders the recognized recovery failure translation", () => {
  render(
    <InstallationFailureMessage code="SERVICE_INSTALL_VOLUME_NOT_EMPTY" />,
  );
  expect(
    screen.getByText(
      "services.installation.failures.SERVICE_INSTALL_VOLUME_NOT_EMPTY",
    ),
  ).toBeTruthy();
});
it("does not render arbitrary persisted tool output", () => {
  render(<InstallationFailureMessage code="token=private" />);
  expect(screen.queryByText(/private/)).toBeNull();
  expect(
    screen.getByText("services.installation.failures.SERVICE_INSTALL_FAILED"),
  ).toBeTruthy();
});

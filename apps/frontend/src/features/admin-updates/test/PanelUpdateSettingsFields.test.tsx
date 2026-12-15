// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  DEFAULT_PANEL_UPDATE_SETTINGS,
  type PanelUpdateSettings,
} from "@shared/types";
import { PanelUpdateSettingsFields } from "../components/PanelUpdateSettingsFields";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { resolvedLanguage: "en" },
  }),
}));
afterEach(cleanup);
function show(initial: Partial<PanelUpdateSettings> = {}, disabled = false) {
  function Form() {
    const [value, setValue] = useState({
      ...structuredClone(DEFAULT_PANEL_UPDATE_SETTINGS),
      ...initial,
    });
    return (
      <>
        <PanelUpdateSettingsFields
          value={value as unknown as Record<string, unknown>}
          disabled={disabled}
          onChange={(field, next) =>
            setValue((previous) => ({ ...previous, [field]: next }))
          }
        />
        <output data-testid="draft">{JSON.stringify(value)}</output>
      </>
    );
  }
  render(<Form />);
}
it("renders independent general and advanced forms without exposing the other field group", () => {
  const props = {
    value: structuredClone(DEFAULT_PANEL_UPDATE_SETTINGS) as unknown as Record<
      string,
      unknown
    >,
    disabled: false,
    onChange: vi.fn(),
  };
  const view = render(<PanelUpdateSettingsFields {...props} view="general" />);
  expect(
    screen.queryByRole("textbox", {
      name: "panelUpdates.fields.pinnedVersion",
    }),
  ).toBeNull();
  expect(
    screen.getByRole("checkbox", {
      name: "panelUpdates.fields.automaticChecks",
    }),
  ).toBeTruthy();
  view.rerender(<PanelUpdateSettingsFields {...props} view="advanced" />);
  expect(
    screen.queryByRole("checkbox", {
      name: "panelUpdates.fields.automaticChecks",
    }),
  ).toBeNull();
  expect(
    screen.getByRole("textbox", { name: "panelUpdates.fields.pinnedVersion" }),
  ).toBeTruthy();
});
const draft = () => JSON.parse(screen.getByTestId("draft").textContent ?? "{}");
it("keeps installation and downloads disabled while allowing automatic checks to be turned off", () => {
  show();
  for (const field of ["automaticDownload", "automaticInstall"])
    expect(
      (
        screen.getByRole("checkbox", {
          name: `panelUpdates.fields.${field}`,
        }) as HTMLInputElement
      ).disabled,
    ).toBe(true);
  fireEvent.click(
    screen.getByRole("checkbox", {
      name: "panelUpdates.fields.automaticChecks",
    }),
  );
  expect(draft()).toMatchObject({
    automaticChecks: false,
    automaticInstall: false,
    automaticDownload: false,
  });
  expect(screen.getByText("panelUpdates.executorHelp")).toBeTruthy();
});
it("clears preview pins and ignored previews when switching back to stable", () => {
  show({
    channel: "testing",
    pinnedVersion: "1.1.0-rc.2",
    ignoredVersions: ["1.0.0-beta.1", "1.0.9"],
  });
  fireEvent.click(
    screen.getByRole("radio", { name: "panelUpdates.channels.stable" }),
  );
  expect(draft()).toMatchObject({
    channel: "stable",
    pinnedVersion: null,
    ignoredVersions: ["1.0.9"],
  });
});
it("lets an administrator type more than one ignored version without losing the separator", () => {
  show();
  const field = screen.getByRole("textbox", {
    name: "panelUpdates.fields.ignoredVersions",
  });
  fireEvent.change(field, { target: { value: "1.0.1," } });
  expect((field as HTMLInputElement).value).toBe("1.0.1,");
  fireEvent.change(field, { target: { value: "1.0.1, 1.0.2" } });
  expect(draft().ignoredVersions).toEqual(["1.0.1", "1.0.2"]);
});
it("disables the whole form for a reader", () => {
  show({}, true);
  const field = screen.getByRole("radio", {
    name: "panelUpdates.channels.stable",
  });
  expect((field as HTMLInputElement).disabled).toBe(true);
});

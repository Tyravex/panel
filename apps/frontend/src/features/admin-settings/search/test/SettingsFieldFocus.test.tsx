// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { SettingsFieldFocus } from "../components/SettingsFieldFocus";
import { ConfigurationFields } from "../../system/components/ConfigurationFields";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("waits for the asynchronous editor and focuses the exact field returned by search", async () => {
  const tree = (loaded: boolean) => (
    <MemoryRouter
      initialEntries={["/admin/settings/system/mail/edit?field=port"]}
    >
      <SettingsFieldFocus />
      <ConfigurationFields
        value={
          loaded
            ? { host: "mail.example.invalid", port: 587 }
            : { host: "mail.example.invalid" }
        }
        disabled={false}
        onChange={vi.fn()}
      />
    </MemoryRouter>
  );
  const view = render(tree(false));
  const host = screen.getByRole("textbox", {
    name: "adminSettings.configuration.fields.host",
  });
  host.focus();
  expect(document.activeElement).toBe(host);
  view.rerender(tree(true));
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole("spinbutton", {
        name: "adminSettings.configuration.fields.port",
      }),
    ),
  );
});
it("rejects unsafe URL field tokens before observing or querying editor controls", () => {
  const observer = vi.fn();
  vi.stubGlobal("MutationObserver", observer);
  render(
    <MemoryRouter
      initialEntries={[
        `/admin/settings/system/mail/edit?field=${encodeURIComponent('port"] input')}`,
      ]}
    >
      <SettingsFieldFocus />
      <div data-setting-field={'port"] input'}>
        <input aria-label="Untrusted field" />
      </div>
    </MemoryRouter>,
  );
  expect(observer).not.toHaveBeenCalled();
  expect(document.activeElement).not.toBe(screen.getByRole("textbox"));
});
it("does not search or alter focus when no field parameter is supplied", () => {
  const observer = vi.fn();
  vi.stubGlobal("MutationObserver", observer);
  render(
    <MemoryRouter initialEntries={["/admin/settings/system/mail/edit"]}>
      <SettingsFieldFocus />
      <input aria-label="SMTP host" />
    </MemoryRouter>,
  );
  expect(observer).not.toHaveBeenCalled();
  expect(document.activeElement).not.toBe(screen.getByRole("textbox"));
});

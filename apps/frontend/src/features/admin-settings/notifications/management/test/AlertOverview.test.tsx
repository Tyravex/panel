// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  DEFAULT_CONFIGURATION,
  defaultAlertManagement,
  type AlertSettings,
} from "@shared/types";
import { AlertOverview } from "../components/AlertOverview";
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../../AlertTestAction", () => ({
  AlertTestAction: () => <button>Test alert</button>,
}));
afterEach(cleanup);

function Editor({ readOnly = false }: { readOnly?: boolean }) {
  const [settings, setSettings] = useState<AlertSettings>({
    ...DEFAULT_CONFIGURATION.alerts,
    enabled: false,
  });
  return (
    <>
      <AlertOverview
        settings={settings}
        disabled={readOnly}
        onChange={(field, value) =>
          setSettings((current) => ({ ...current, [field]: value }))
        }
        onConfigure={vi.fn()}
      />
      <output data-testid="draft">{JSON.stringify(settings)}</output>
    </>
  );
}
it("only changes the draft and keeps monitoring thresholds when a rule is disabled and re-enabled", () => {
  render(<Editor />);
  const node = screen.getByRole("switch", {
    name: "adminSettings.configuration.fields.offlineMinutes",
  });
  fireEvent.click(node);
  let settings = JSON.parse(screen.getByTestId("draft").textContent!);
  expect(settings.enabled).toBe(false);
  expect(settings.offlineMinutes).toBe(
    DEFAULT_CONFIGURATION.alerts.offlineMinutes,
  );
  expect(settings.management.rules[0]).toMatchObject({
    event: "nodeOffline",
    enabled: false,
  });
  fireEvent.click(node);
  settings = JSON.parse(screen.getByTestId("draft").textContent!);
  expect(settings.management.rules[0].enabled).toBe(true);
});
it("synchronizes the legacy failure flag and rule policy without erasing custom recipients", () => {
  const settings = {
    ...DEFAULT_CONFIGURATION.alerts,
    management: {
      ...defaultAlertManagement(),
      silenceExpectedMaintenance: true,
    },
  };
  const change = vi.fn();
  render(
    <AlertOverview
      settings={settings}
      disabled={false}
      onChange={change}
      onConfigure={vi.fn()}
    />,
  );
  fireEvent.click(
    screen.getByRole("switch", {
      name: "adminSettings.configuration.fields.jobFailures",
    }),
  );
  expect(change).toHaveBeenCalledWith("jobFailures", false);
  expect(change.mock.calls[0][1].silenceExpectedMaintenance).toBe(true);
});
it("keeps read-only switches disabled and does not offer a test send", () => {
  render(<Editor readOnly />);
  for (const control of screen.getAllByRole("switch"))
    expect((control as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole("button", { name: "Test alert" })).toBeNull();
});

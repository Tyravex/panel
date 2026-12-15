// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import en from "@/shared/i18n/locales/en/setup.json";
import pl from "@/shared/i18n/locales/pl/setup.json";
import { SetupPage } from "../ui/SetupPage";

const text = en.setup;
const mocks = vi.hoisted(() => ({ checks: vi.fn(), finish: vi.fn() }));
vi.mock("../api/setup.api", () => ({
  setupChecks: mocks.checks,
  finishSetup: mocks.finish,
  setupStatus: vi.fn(),
}));
vi.mock("@/shared/ui/timezone-select/TimezoneSelect", () => ({
  TimezoneSelect: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (value: string) => void;
  }) => (
    <select
      aria-label="Time zone"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option>UTC</option>
      <option>Europe/Warsaw</option>
    </select>
  ),
}));
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  mocks.checks.mockResolvedValue({
    ready: true,
    checks: [
      { key: "runtime", status: "passed" },
      { key: "disk", status: "passed" },
    ],
    report: {
      runtime: { nodeMajor: 24 },
      storage: { freeBytes: 8 * 1024 ** 3 },
    },
  });
});
afterEach(cleanup);
async function page(language: "en" | "pl" = "en") {
  const instance = createInstance();
  await instance.use(initReactI18next).init({
    resources: { en: { translation: en }, pl: { translation: pl } },
    lng: language,
    interpolation: { escapeValue: false },
  });
  render(
    <I18nextProvider i18n={instance}>
      <SetupPage />
    </I18nextProvider>,
  );
}
it.each([
  { language: "en" as const, resource: en },
  { language: "pl" as const, resource: pl },
])(
  "keeps advanced host instructions in the wizard without navigating to an inactive service ($language)",
  async ({ language, resource }) => {
    const labels = resource.setup;
    await page(language);
    fireEvent.change(screen.getByLabelText(labels.token), {
      target: { value: "ab".repeat(32) },
    });
    fireEvent.click(screen.getByRole("button", { name: labels.check }));
    await screen.findByText(labels.codeVerified);
    fireEvent.change(
      screen.getByRole("combobox", { name: labels.installationMode }),
      { target: { value: "advanced" } },
    );
    expect(screen.getByText(labels.hostPreparationHelp)).toBeTruthy();
    const summary = screen.getByText(labels.hostLaunchInstructions);
    const details = summary.closest("details")!;
    expect(details.open).toBe(false);
    fireEvent.click(summary);
    expect(details.open).toBe(true);
    expect(screen.getByText(".\\install-panel.cmd")).toBeTruthy();
    expect(screen.getByText("sh ./install-panel.sh")).toBeTruthy();
    expect(document.querySelector('a[href*="18081"]')).toBeNull();
    expect(
      (screen.getByRole("button", { name: labels.next }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    expect(mocks.checks).toHaveBeenCalledTimes(1);
    expect(mocks.finish).not.toHaveBeenCalled();
  },
);
async function owner() {
  fireEvent.change(screen.getByLabelText(text.token), {
    target: { value: "ab".repeat(32) },
  });
  fireEvent.click(screen.getByRole("button", { name: text.check }));
  await screen.findByText(text.codeVerified);
  fireEvent.click(screen.getByRole("button", { name: text.next }));
  fireEvent.change(screen.getByLabelText(text.username), {
    target: { value: "test-owner" },
  });
  fireEvent.change(screen.getByLabelText(text.email), {
    target: { value: "owner@example.test" },
  });
}
it("explains the installation code on hover and keyboard focus without exposing its value", async () => {
  await page();
  fireEvent.change(screen.getByLabelText(text.token), {
    target: { value: "ab".repeat(32) },
  });
  const info = screen.getByRole("button", {
    name: text.infoAbout.replace("{{field}}", text.token),
  });
  fireEvent.mouseEnter(info.parentElement!);
  expect(screen.getByRole("tooltip").textContent).toContain("setup-token");
  expect(screen.getByRole("tooltip").textContent).toContain(
    "/opt/tyravex/setup-token",
  );
  expect(screen.getByRole("tooltip").textContent).not.toContain(
    "ab".repeat(32),
  );
  fireEvent.mouseLeave(info.parentElement!);
  fireEvent.focus(info);
  expect(screen.getByRole("tooltip")).toBeTruthy();
  fireEvent.keyDown(info, { key: "Escape" });
  expect(screen.queryByRole("tooltip")).toBeNull();
});
it("collapses a verified code, shows measured values and invalidates readiness when it is edited", async () => {
  await page();
  fireEvent.change(screen.getByLabelText(text.token), {
    target: { value: "ab".repeat(32) },
  });
  fireEvent.click(screen.getByRole("button", { name: text.check }));
  await screen.findByText(text.codeVerified);
  expect(screen.queryByLabelText(text.token)).toBeNull();
  expect(screen.getByText("Node.js 24")).toBeTruthy();
  expect(screen.getByText("8 GiB")).toBeTruthy();
  expect(document.querySelector("details")?.open).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: text.changeCode }));
  fireEvent.change(screen.getByLabelText(text.token), {
    target: { value: "cd".repeat(32) },
  });
  expect(
    (screen.getByRole("button", { name: text.next }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});
it("leaves failed checks expanded and keeps the code available for correction", async () => {
  mocks.checks.mockResolvedValue({
    ready: false,
    checks: [{ key: "database", status: "failed" }],
  });
  await page();
  fireEvent.change(screen.getByLabelText(text.token), {
    target: { value: "ab".repeat(32) },
  });
  fireEvent.click(screen.getByRole("button", { name: text.check }));
  await screen.findByText(text.database);
  expect(document.querySelector("details")?.open).toBe(true);
  expect(screen.getByLabelText(text.token)).toBeTruthy();
  expect(
    (screen.getByRole("button", { name: text.next }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});
it("shows password mismatch and matching status and reveals only the selected password field", async () => {
  await page();
  await owner();
  fireEvent.change(screen.getByLabelText(text.password), {
    target: { value: "test-password-only" },
  });
  fireEvent.change(screen.getByLabelText(text.confirmPassword), {
    target: { value: "different" },
  });
  expect(screen.getByText(text.passwordsMismatch)).toBeTruthy();
  expect(
    screen.getByLabelText(text.confirmPassword).getAttribute("aria-invalid"),
  ).toBe("true");
  fireEvent.click(
    screen.getByRole("button", {
      name: `${text.showPassword}: ${text.password}`,
    }),
  );
  expect(screen.getByLabelText(text.password).getAttribute("type")).toBe(
    "text",
  );
  expect(screen.getByLabelText(text.confirmPassword).getAttribute("type")).toBe(
    "password",
  );
  fireEvent.change(screen.getByLabelText(text.confirmPassword), {
    target: { value: "test-password-only" },
  });
  expect(screen.getByText(text.passwordsMatch)).toBeTruthy();
  expect(
    screen.getByLabelText(text.confirmPassword).hasAttribute("aria-invalid"),
  ).toBe(false);
  fireEvent.click(
    screen.getByRole("button", {
      name: `${text.hidePassword}: ${text.password}`,
    }),
  );
  expect(screen.getByLabelText(text.password).getAttribute("type")).toBe(
    "password",
  );
});
it("reviews human-readable values and edits a section without submitting or losing its fields", async () => {
  await page();
  await owner();
  fireEvent.change(screen.getByLabelText(text.password), {
    target: { value: "test-password-only" },
  });
  fireEvent.change(screen.getByLabelText(text.confirmPassword), {
    target: { value: "test-password-only" },
  });
  fireEvent.click(screen.getByRole("button", { name: text.next }));
  fireEvent.change(screen.getByLabelText(text.panelName), {
    target: { value: "Test panel name" },
  });
  fireEvent.change(screen.getByRole("combobox", { name: text.language }), {
    target: { value: "pl" },
  });
  fireEvent.change(screen.getByLabelText("Time zone"), {
    target: { value: "Europe/Warsaw" },
  });
  fireEvent.click(screen.getByRole("button", { name: text.next }));
  fireEvent.click(screen.getByRole("button", { name: text.next }));
  expect(screen.getByText("Polski")).toBeTruthy();
  expect(screen.getByText(/\(Europe\/Warsaw\)/)).toBeTruthy();
  expect(screen.queryByText("test-password-only")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: `${text.edit}: ${text.steps[2]}` }),
  );
  expect(
    (screen.getByLabelText(text.panelName) as HTMLInputElement).value,
  ).toBe("Test panel name");
  expect((screen.getByLabelText("Time zone") as HTMLSelectElement).value).toBe(
    "Europe/Warsaw",
  );
  expect(mocks.finish).not.toHaveBeenCalled();
});

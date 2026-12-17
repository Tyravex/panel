// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import type { PanelResetPlan } from "@shared/types";
import en from "@/shared/i18n/locales/en/panelReset.json";
import pl from "@/shared/i18n/locales/pl/panelReset.json";
import { PanelReset } from "../PanelReset";
import { ResetReview } from "../ResetReview";

const api = vi.hoisted(() => ({
  preview: vi.fn(),
  execute: vi.fn(),
  progress: vi.fn(),
}));
vi.mock("../reset.api", () => ({ resetApi: api }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const plan: PanelResetPlan = {
  mode: "full",
  keep: [],
  id: "preview",
  expiresAt: new Date(Date.now() + 600000).toISOString(),
  effectiveKeep: [],
  tables: [],
  blockers: [],
  confirmation: "RESET abcd",
  mfaRequired: true,
};
async function show(component: React.ReactNode, language = "pl") {
  const i18n = createInstance();
  await i18n.use(initReactI18next).init({
    lng: language,
    resources: { en: { translation: en }, pl: { translation: pl } },
    interpolation: { escapeValue: false },
  });
  render(<I18nextProvider i18n={i18n}>{component}</I18nextProvider>);
}
it.each(["pl", "en"])(
  "prepares a full reset without executing it (%s)",
  async (language) => {
    api.preview.mockResolvedValue(plan);
    await show(<PanelReset />, language);
    fireEvent.click(
      screen.getByRole("button", {
        name:
          language === "pl"
            ? pl.panelReset.prepareFull
            : en.panelReset.prepareFull,
      }),
    );
    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith({ mode: "full", keep: [] }),
    );
    expect(api.execute).not.toHaveBeenCalled();
    await screen.findByText(
      language === "pl" ? pl.panelReset.review : en.panelReset.review,
    );
  },
);
it("allows changing retained categories before generating a plan", async () => {
  api.preview.mockResolvedValue({ ...plan, mode: "selective" });
  await show(<PanelReset />);
  fireEvent.click(
    screen.getByRole("checkbox", { name: /Historia i powiadomienia/ }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: pl.panelReset.prepareSelective }),
  );
  await waitFor(() =>
    expect(api.preview).toHaveBeenCalledWith({
      mode: "selective",
      keep: expect.not.arrayContaining(["history"]),
    }),
  );
});
it("requires the exact phrase, password and MFA; blockers always prevent execution", async () => {
  const execute = vi.fn().mockResolvedValue(undefined);
  await show(
    <ResetReview
      plan={plan}
      busy={false}
      onCancel={() => {}}
      onExecute={execute}
    />,
  );
  const button = screen.getByRole("button", {
    name: pl.panelReset.execute,
  }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Wpisz dokładnie: RESET abcd"), {
    target: { value: plan.confirmation },
  });
  fireEvent.change(screen.getByLabelText(pl.panelReset.password), {
    target: { value: "test-password" },
  });
  expect(button.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText(pl.panelReset.mfa), {
    target: { value: "123456" },
  });
  expect(button.disabled).toBe(false);
  fireEvent.click(button);
  await waitFor(() =>
    expect(execute).toHaveBeenCalledWith(
      plan.confirmation,
      "test-password",
      "123456",
    ),
  );
  cleanup();
  await show(
    <ResetReview
      plan={{ ...plan, blockers: ["RESET_REMOTE_RESOURCES"] }}
      busy={false}
      onCancel={() => {}}
      onExecute={execute}
    />,
  );
  expect(
    (
      screen.getByRole("button", {
        name: pl.panelReset.execute,
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(screen.getByRole("alert").textContent).toContain(
    pl.panelReset.errors.RESET_REMOTE_RESOURCES,
  );
});

it.each(["pl", "en"])(
  "shows automatic plugin cleanup and orphaned data in the review (%s)",
  async (language) => {
    const execute = vi.fn();
    const messages = language === "pl" ? pl.panelReset : en.panelReset;
    await show(
      <ResetReview
        plan={{
          ...plan,
          plugins: [
            {
              id: "tyravex.user-last-seen",
              version: null,
              schema: "plugin_user_last_seen",
              retained: false,
              orphaned: true,
              tables: [{ name: "logins", count: 2 }],
            },
          ],
          unknownPluginSchemas: ["operator_extension"],
        }}
        busy={false}
        onCancel={() => {}}
        onExecute={execute}
      />,
      language,
    );
    expect(screen.getByText(messages.plugins.title)).toBeTruthy();
    expect(screen.getByText(messages.plugins.help)).toBeTruthy();
    expect(screen.getByText(messages.plugins.orphaned)).toBeTruthy();
    expect(screen.getByText("plugin_user_last_seen")).toBeTruthy();
    expect(
      screen.getByText(new RegExp(messages.plugins.unknownSchemas)),
    ).toBeTruthy();
    expect(
      screen.getByText("operator_extension", { exact: false }),
    ).toBeTruthy();
    expect(execute).not.toHaveBeenCalled();
  },
);

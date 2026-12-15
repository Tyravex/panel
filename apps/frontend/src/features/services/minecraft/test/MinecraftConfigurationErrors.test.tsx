// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createInstance, type i18n } from "i18next";
import { MinecraftConfigurationForm } from "../MinecraftConfigurationForm";
import pl from "@/shared/i18n/locales/pl/services.json";
import en from "@/shared/i18n/locales/en/services.json";
import plCommon from "@/shared/i18n/locales/pl/common.json";
import enCommon from "@/shared/i18n/locales/en/common.json";
import plNetwork from "@/shared/i18n/locales/pl/network.json";
import enNetwork from "@/shared/i18n/locales/en/network.json";

const mock = vi.hoisted(() => ({
  translate: vi.fn(),
  get: vi.fn(),
  patch: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: mock.translate }),
}));
vi.mock("@/shared/api/client", () => ({
  api: { get: mock.get, patch: mock.patch },
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({ markSaved: vi.fn() }),
}));

let translator: i18n;
const data = {
  serviceId: "s",
  editable: true,
  expectedUpdatedAt: "2026-12-04T10:00:00Z",
  networkAllocated: true,
  versions: [{ id: "1.21.4", channel: "release" }],
  configuration: null,
};
beforeEach(() => {
  vi.resetAllMocks();
  mock.get.mockResolvedValue({ data });
});
afterEach(cleanup);
async function language(lng: string) {
  translator = createInstance();
  await translator.init({
    lng,
    fallbackLng: false,
    resources: {
      pl: { translation: { ...pl, ...plCommon, ...plNetwork } },
      en: { translation: { ...en, ...enCommon, ...enNetwork } },
    },
  });
  mock.translate.mockImplementation(translator.t.bind(translator));
}
async function submit() {
  fireEvent.change(
    await screen.findByRole("combobox", {
      name: translator.t("services.minecraft.version"),
    }),
    { target: { value: "1.21.4" } },
  );
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(
    screen.getByRole("button", { name: translator.t("common.save") }),
  );
}
describe.each(["pl", "en"])(
  "Minecraft provisioning error messages in %s",
  (lng) => {
    it("translates denied configuration reads instead of showing the backend code", async () => {
      await language(lng);
      mock.get.mockRejectedValue({
        response: { data: { message: "SERVICE_PERMISSION_REQUIRED" } },
      });
      render(<MinecraftConfigurationForm serviceId="s" />);
      await waitFor(() =>
        expect(screen.getByRole("alert").textContent).toBe(
          translator.t("services.live.errors.SERVICE_PERMISSION_REQUIRED"),
        ),
      );
      expect(mock.get).toHaveBeenCalledTimes(1);
      expect(mock.patch).not.toHaveBeenCalled();
    });
    it("uses a translated fallback for an unrecognized English validation error", async () => {
      await language(lng);
      mock.get.mockRejectedValue(
        new Error("Select a Minecraft version, a TCP port and accept the EULA"),
      );
      render(<MinecraftConfigurationForm serviceId="s" />);
      await waitFor(() =>
        expect(screen.getByRole("alert").textContent).toBe(
          translator.t("common.error"),
        ),
      );
      expect(screen.queryByText(/Select a Minecraft/)).toBeNull();
    });
    it("translates software save errors and keeps the selected version", async () => {
      await language(lng);
      mock.patch.mockRejectedValue({
        response: { data: { message: "SOFTWARE_VERSION_UNAVAILABLE" } },
      });
      render(<MinecraftConfigurationForm serviceId="s" />);
      await submit();
      await waitFor(() =>
        expect(screen.getByRole("alert").textContent).toBe(
          translator.t("services.software.errors.SOFTWARE_VERSION_UNAVAILABLE"),
        ),
      );
      expect((screen.getByRole("combobox") as HTMLSelectElement).value).toBe(
        "1.21.4",
      );
      expect(mock.patch).toHaveBeenCalledWith("/services/s/minecraft", {
        expectedUpdatedAt: data.expectedUpdatedAt,
        version: "1.21.4",
        eulaAccepted: true,
      });
    });
    it("preserves the dedicated administrator-managed network error mapping", async () => {
      await language(lng);
      mock.patch.mockRejectedValue({
        isAxiosError: true,
        response: { data: { message: "NETWORK_ADMIN_MANAGED" } },
      });
      render(<MinecraftConfigurationForm serviceId="s" />);
      await submit();
      await waitFor(() =>
        expect(screen.getByRole("alert").textContent).toBe(
          translator.t("network.errors.NETWORK_ADMIN_MANAGED"),
        ),
      );
    });
  },
);

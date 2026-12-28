import { createInstance } from "i18next";
import { describe, expect, it } from "vitest";
import pl from "@/shared/i18n/locales/pl/services.json";
import en from "@/shared/i18n/locales/en/services.json";
import plCommon from "@/shared/i18n/locales/pl/common.json";
import enCommon from "@/shared/i18n/locales/en/common.json";
import { workspaceError } from "@/entities/service/lib/workspaceError";

describe("Workspace error localization", () => {
  it.each(["pl", "en"])(
    "localizes Minecraft controls through the owning namespace in %s",
    async (lng) => {
      const i18n = createInstance();
      await i18n.init({
        lng,
        resources: {
          pl: { translation: { ...pl, ...plCommon } },
          en: { translation: { ...en, ...enCommon } },
        },
      });
      for (const code of ["MC_CONTROLS_REQUIRED", "MC_CONTROLS_UNAVAILABLE"]) {
        const actual = workspaceError(
          { response: { data: { message: code } } },
          i18n.t,
        );
        expect(actual).toBe(i18n.t(`services.minecraftTools.errors.${code}`));
        expect(actual).not.toBe(code);
      }
      expect(workspaceError(new Error("CONSOLE_SERVICE_STOPPED"), i18n.t)).toBe(
        i18n.t("services.live.errors.CONSOLE_SERVICE_STOPPED"),
      );
      expect(workspaceError(new Error("MC_FUTURE_ERROR"), i18n.t)).toBe(
        i18n.t("common.error"),
      );
      expect(workspaceError(new Error("FUTURE_ERROR_2"), i18n.t)).toBe(
        i18n.t("common.error"),
      );
      expect(
        workspaceError(
          new Error("Untranslated implementation details"),
          i18n.t,
        ),
      ).toBe(i18n.t("common.error"));
      for (const code of [
        "SERVICE_RESTART_POLICY_CONFLICT",
        "SERVICE_SFTP_DISABLED",
      ]) {
        expect(
          workspaceError({ response: { data: { message: code } } }, i18n.t),
        ).toBe(i18n.t(`services.live.errors.${code}`));
        expect(i18n.t(`services.live.errors.${code}`)).not.toBe(
          `services.live.errors.${code}`,
        );
      }
    },
  );
});

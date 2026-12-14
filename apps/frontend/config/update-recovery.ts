import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

/** Generate the public fallback from the same translation catalog as the panel. */
export function updateRecovery(): Plugin {
  const translations = () =>
    Object.fromEntries(
      ["pl", "en"].map((language) => {
        const value = JSON.parse(
          fs.readFileSync(
            path.resolve(
              __dirname,
              `../src/shared/i18n/locales/${language}/panelUpdates.json`,
            ),
            "utf8",
          ),
        ).panelUpdates;
        const common = JSON.parse(
          fs.readFileSync(
            path.resolve(
              __dirname,
              `../src/shared/i18n/locales/${language}/common.json`,
            ),
            "utf8",
          ),
        ).common;
        return [
          language,
          {
            ...value.deployment,
            hostPhases: value.installer.phases,
            copyright: common.copyright,
          },
        ];
      }),
    );
  return {
    name: "tyravex-update-recovery",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "update-recovery-translations.json",
        source: JSON.stringify(translations()),
      });
    },
    configureServer(server) {
      server.middlewares.use(
        "/update-recovery-translations.json",
        (_request, response) => {
          response.setHeader("Content-Type", "application/json");
          response.end(JSON.stringify(translations()));
        },
      );
    },
  };
}

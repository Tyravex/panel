import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { resolvePluginPresentation } from "@shared/types";
import { supportCenterPlugin } from "../support-center/manifest";
import { userLastSeenPlugin } from "../user-last-seen/manifest";
import supportMetadata from "../support-center/plugin.manifest.json";
import lastSeenMetadata from "../user-last-seen/plugin.manifest.json";

it.each([
  ["support-center", supportCenterPlugin, supportMetadata],
  ["user-last-seen", userLastSeenPlugin, lastSeenMetadata],
] as const)(
  "keeps %s metadata owned by the plugin and identical in frontend and backend",
  (directory, manifest, metadata) => {
    const backend = JSON.parse(
      readFileSync(
        resolve(
          process.cwd(),
          "../backend/src/plugins",
          directory,
          "plugin.manifest.json",
        ),
        "utf8",
      ),
    );
    expect(metadata).toEqual(backend);
    expect(manifest).toMatchObject(metadata);
    expect(manifest.name).toBe(metadata.presentation.locales.en.name);
    expect(manifest.description).toBe(
      metadata.presentation.locales.en.description,
    );
    for (const [language, presentation] of Object.entries(
      metadata.presentation.locales,
    )) {
      expect(
        resolvePluginPresentation(
          manifest.id,
          `${language}-${language.toUpperCase()}`,
          manifest.presentation,
        ),
      ).toEqual(presentation);
      for (const text of Object.values(presentation))
        expect(text).not.toMatch(/\uFFFD|\p{L}\?\p{L}/u);
    }
    expect(
      resolvePluginPresentation(manifest.id, "fr", manifest.presentation),
    ).toEqual(metadata.presentation.locales.en);
  },
);

it("does not provide a business-name catalog in the host resolver", () => {
  for (const manifest of [supportCenterPlugin, userLastSeenPlugin])
    expect(resolvePluginPresentation(manifest.id, "pl")).toEqual({
      name: manifest.id,
      description: "",
    });
});

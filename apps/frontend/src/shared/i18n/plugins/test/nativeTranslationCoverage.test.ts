import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createInstance } from "i18next";
import * as ts from "typescript";
import {
  sourceFiles,
  staticTranslationCalls,
} from "../../test/helpers/sourceTranslations";

const frontend = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../..",
);
const directory = join(frontend, "src/plugins");
// Host infrastructure folders also live here; only composed plugins own manifests.
const plugins = readdirSync(directory, { withFileTypes: true })
  .filter(
    (item) =>
      item.isDirectory() &&
      existsSync(join(directory, item.name, "plugin.manifest.json")),
  )
  .map((item) => ({
    root: join(directory, item.name),
    manifest: JSON.parse(
      readFileSync(join(directory, item.name, "plugin.manifest.json"), "utf8"),
    ) as {
      id: string;
      translations: { namespace: string; languages: string[] };
    },
  }));

describe("all compiled native plugin translations", () => {
  it("resolves each plugin's finite UI keys in its own namespace without a fallback language", async () => {
    const config = ts.readConfigFile(
      join(frontend, "tsconfig.json"),
      ts.sys.readFile,
    );
    const parsed = ts.parseJsonConfigFileContent(
      config.config,
      ts.sys,
      frontend,
    );
    const program = ts.createProgram(parsed.fileNames, parsed.options);
    const missing: string[] = [];
    for (const plugin of plugins) {
      const calls = sourceFiles(plugin.root).flatMap((file) =>
        staticTranslationCalls(file, program, true),
      );
      const locales: Record<
        string,
        Record<string, string>
      > = Object.fromEntries(
        plugin.manifest.translations.languages.map((language) => [
          language,
          JSON.parse(
            readFileSync(
              join(plugin.root, "locales", `${language}.json`),
              "utf8",
            ),
          ),
        ]),
      );
      const reference = locales.en;
      for (const [language, locale] of Object.entries(locales)) {
        expect(
          Object.keys(locale).sort(),
          `${plugin.manifest.id}:${language}`,
        ).toEqual(Object.keys(reference).sort());
        for (const [key, value] of Object.entries(locale)) {
          expect(
            value.trim(),
            `${plugin.manifest.id}:${language}:${key}`,
          ).not.toBe("");
          const parameters = (text: string) =>
            [...text.matchAll(/{{\s*([^{}]+?)\s*}}/g)]
              .map((match) => match[1])
              .sort();
          expect(parameters(value), key).toEqual(parameters(reference[key]));
        }
        const instance = createInstance();
        await instance.init({
          lng: language,
          fallbackLng: false,
          defaultNS: plugin.manifest.translations.namespace,
          resources: {
            [language]: { [plugin.manifest.translations.namespace]: locale },
          },
        });
        for (const call of calls)
          if (
            !instance.exists(call.key) ||
            typeof instance.t(call.key) !== "string"
          )
            missing.push(
              `${plugin.manifest.id}:${language}:${call.key} (${call.location})`,
            );
      }
    }
    expect(missing).toEqual([]);
  }, 30000);
});

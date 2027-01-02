import {
  sourceFiles,
  staticTranslationCalls,
} from "./helpers/sourceTranslations";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createInstance } from "i18next";
import * as ts from "typescript";
import { describe, expect, it } from "vitest";
import { NATIVE_ARCHIVE_RECIPES } from "@shared/types";
import {
  accountSection,
  adminSections,
  type SidebarItem,
} from "@/widgets/sidebar/config/navigation";
import { userNavigation } from "@/features/navigation/config/user-navigation";

const sourceRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const localesRoot = join(sourceRoot, "shared/i18n/locales");
const languages = ["en", "pl"] as const;
type Tree = { [key: string]: string | Tree };

function loadResources(language: string): Tree {
  const directory = join(localesRoot, language);
  const manifest = JSON.parse(
    readFileSync(join(directory, "manifest.json"), "utf8"),
  );
  const resources: Tree = {};
  for (const filename of manifest.translations.files as string[]) {
    const resource = JSON.parse(
      readFileSync(join(directory, filename), "utf8"),
    );
    const section = filename.slice(0, -5);
    expect(Object.keys(resource), `${language}/${filename}`).toEqual([section]);
    expect(resources).not.toHaveProperty(section);
    resources[section] = resource[section];
  }
  return resources;
}

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  return Object.fromEntries(
    Object.entries(tree).flatMap(([key, value]) => {
      const fullKey = prefix ? `${prefix}.${key}` : key;
      return typeof value === "string"
        ? [[fullKey, value]]
        : Object.entries(flatten(value, fullKey));
    }),
  );
}

describe("built-in translation resources", () => {
  const resources = Object.fromEntries(
    languages.map((language) => [language, loadResources(language)]),
  );
  const flat = Object.fromEntries(
    languages.map((language) => [language, flatten(resources[language])]),
  );
  const normalizePlural = (key: string) =>
    key.replace(/_(zero|one|two|few|many|other)$/, "");

  it("declares every runtime locale module in its language manifest", () => {
    for (const language of languages) {
      const directory = join(localesRoot, language);
      const manifest = JSON.parse(
        readFileSync(join(directory, "manifest.json"), "utf8"),
      );
      const files = readdirSync(directory).filter(
        (file) =>
          file.endsWith(".json") &&
          !["manifest.json", "common.legacy.json"].includes(file),
      );
      expect([...manifest.translations.files].sort(), language).toEqual(
        files.sort(),
      );
    }
  });

  it("translates configured sidebar groups and nested items without label fallbacks", () => {
    const sections = [...adminSections, accountSection];
    const itemKeys = (items: SidebarItem[]): string[] =>
      items.flatMap((item) => [
        item.labelKey ??
          `navigation.${item.label.toLowerCase().replace(/\W+/g, "")}`,
        ...itemKeys(item.children ?? []),
      ]);
    const keys = [
      ...sections.map((section) => `sidebar.sections.${section.id}`),
      ...itemKeys(sections.flatMap((section) => section.items)),
      ...userNavigation.map(
        (item) => item.labelKey ?? `sidebar.userNavigation.${item.id}`,
      ),
    ];
    for (const language of languages) {
      expect(
        keys.filter((key) => !flat[language][key]),
        language,
      ).toEqual([]);
    }
  });

  it("resolves every compiled native game's help from the namespace used by its form", () => {
    for (const language of languages) {
      for (const recipe of NATIVE_ARCHIVE_RECIPES) {
        const key = `services.nativeGames.recipes.${recipe.id}.help`;
        expect(flat[language][key], `${language}:${key}`).toBeTruthy();
        expect(
          flat[language][`services.steamGames.recipes.${recipe.id}.help`],
        ).toBeUndefined();
      }
    }
  });

  it("keeps the same sections and keys while allowing language-specific plural forms", () => {
    const keys = (language: string) =>
      [...new Set(Object.keys(flat[language]).map(normalizePlural))].sort();
    expect(keys("pl")).toEqual(keys("en"));
  });

  it("preserves Polish console messages without lossy ASCII substitutions", () => {
    const expected = {
      "services.workspace.console.input.checking":
        "Sprawdzanie stanu us\u0142ugi i dost\u0119pno\u015bci wej\u015bcia konsoli\u2026",
      "services.workspace.console.input.stdinDisabled":
        "Kontener tej us\u0142ugi nie udost\u0119pnia wej\u015bcia konsoli. Administrator musi zaktualizowa\u0107 \u015brodowisko us\u0142ugi.",
      "services.workspace.console.input.unavailable":
        "Wej\u015bcie konsoli jest niedost\u0119pne dla tej us\u0142ugi. Od\u015bwie\u017c jego stan lub skontaktuj si\u0119 z administratorem.",
      "services.live.errors.SERVICE_CONSOLE_INPUT_UNAVAILABLE":
        "Agent nie obs\u0142uguje jeszcze wysy\u0142ania polece\u0144 konsoli. Od\u015bwie\u017c stan po aktualizacji agenta.",
    };
    for (const [key, value] of Object.entries(expected)) {
      expect(flat.pl[key], key).toBe(value);
      expect(flat.pl[key], key).not.toContain("?");
      expect(flat.pl[key], key).toMatch(
        /[\u0105\u0107\u0119\u0142\u0144\u00f3\u015b\u017a\u017c]/u,
      );
    }
    expect(flat.en["services.workspace.console.input.checking"]).toBe(
      "Checking the service state and console input availability\u2026",
    );
  });

  it("contains no damaged UTF-8 markers in rendered source files", () => {
    const damaged =
      /\ufffd|\u00c2[\u0080-\u00bf]|\u00c3[\u0080-\u00bf]|\u00e2[\u0080-\u00bf\u2018-\u203a]|\u00e2\u20ac[\u0090-\u00bf\u2010-\u203a]/u;
    const failures: string[] = [];
    for (const file of sourceFiles(sourceRoot)) {
      const text = readFileSync(file, "utf8");
      // Parsing every clean file is costly. Escapes still need AST decoding even
      // when the raw UTF-8 bytes contain no suspicious characters.
      if (!damaged.test(text) && !/\\(?:u|x)/u.test(text)) continue;
      const source = ts.createSourceFile(
        file,
        text,
        ts.ScriptTarget.Latest,
        true,
      );
      const visit = (node: ts.Node) => {
        if (
          (ts.isStringLiteralLike(node) || ts.isJsxText(node)) &&
          damaged.test(node.text)
        )
          failures.push(file);
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(failures).toEqual([]);
  });

  it("preserves interpolation parameters and contains no empty or damaged text", () => {
    const parameters = (text: string) =>
      [...text.matchAll(/{{\s*(-?[^{}]+?)\s*}}/g)]
        .map((match) => match[1])
        .sort();
    for (const language of languages)
      for (const [key, value] of Object.entries(flat[language])) {
        expect(value.trim(), `${language}:${key}`).not.toBe("");
        expect(value, `${language}:${key}`).not.toMatch(/\uFFFD|Ã.|Â\s/);
        // Lossy encoding can replace letters with ASCII question marks instead of U+FFFD.
        if (language === "pl") {
          expect(value, `${language}:${key}`).not.toMatch(
            /\p{L}\?(?=\p{L}|\s+\p{Ll})|\?{2,}|\d\s+\?\s+\d/u,
          );
        }
        const counterpart =
          flat.en[key] ?? flat.en[`${normalizePlural(key)}_other`];
        expect(parameters(value), `${language}:${key}`).toEqual(
          parameters(counterpart),
        );
      }
  });

  it("resolves static keys and finite typed UI variants without relying on English fallback", async () => {
    const frontendRoot = resolve(sourceRoot, "..");
    const config = ts.readConfigFile(
      join(frontendRoot, "tsconfig.json"),
      ts.sys.readFile,
    );
    const parsed = ts.parseJsonConfigFileContent(
      config.config,
      ts.sys,
      frontendRoot,
    );
    const program = ts.createProgram(parsed.fileNames, parsed.options);
    const calls = sourceFiles(sourceRoot).flatMap((file) =>
      staticTranslationCalls(file, program),
    );
    const failures: string[] = [];
    for (const language of languages) {
      const instance = createInstance();
      await instance.init({
        lng: language,
        fallbackLng: false,
        resources: { [language]: { translation: resources[language] } },
      });
      for (const { key, location } of calls)
        for (const count of [0, 1, 2, 5, 12, 22]) {
          if (
            !instance.exists(key, { count }) ||
            typeof instance.t(key, { count }) !== "string"
          ) {
            failures.push(`${language}:${key} (${location}, count=${count})`);
            break;
          }
        }
    }
    expect(failures).toEqual([]);
  }, 30_000);
});

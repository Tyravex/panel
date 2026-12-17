import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createInstance } from "i18next";
import * as ts from "typescript";
import { describe, expect, it } from "vitest";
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

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    if (entry.isDirectory())
      return ["test", "__tests__", "locales"].includes(entry.name)
        ? []
        : sourceFiles(file);
    return /\.tsx?$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name)
      ? [file]
      : [];
  });
}

// Dynamic API and plugin keys require their own module contract tests.
function staticTranslationCalls(
  file: string,
  program: ts.Program,
): { key: string; location: string }[] {
  const source = program.getSourceFile(file)!;
  const checker = program.getTypeChecker();
  const prefixes = new Map<string, string>();
  function hookPrefix(node: ts.Expression, depth = 0): string | undefined {
    if (!ts.isCallExpression(node) || depth > 3) return undefined;
    if (
      ts.isIdentifier(node.expression) &&
      node.expression.text === "useTranslation"
    ) {
      const options = node.arguments[1];
      if (options && ts.isObjectLiteralExpression(options)) {
        const property = options.properties.find(
          (item) =>
            ts.isPropertyAssignment(item) &&
            item.name.getText() === "keyPrefix",
        );
        if (
          property &&
          ts.isPropertyAssignment(property) &&
          ts.isStringLiteralLike(property.initializer)
        )
          return `${property.initializer.text}.`;
      }
      return undefined;
    }
    // Resolve the actual imported wrapper declaration rather than guessing from its name.
    let symbol = checker.getSymbolAtLocation(node.expression);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias)
      symbol = checker.getAliasedSymbol(symbol);
    const declaration = symbol?.valueDeclaration;
    if (
      declaration &&
      ts.isVariableDeclaration(declaration) &&
      declaration.initializer &&
      ts.isArrowFunction(declaration.initializer)
    ) {
      const body = declaration.initializer.body;
      if (ts.isCallExpression(body)) return hookPrefix(body, depth + 1);
    }
    return undefined;
  }
  function findPrefixes(node: ts.Node) {
    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      ts.isObjectBindingPattern(node.name)
    ) {
      const prefix = hookPrefix(node.initializer);
      if (prefix)
        for (const binding of node.name.elements) {
          if ((binding.propertyName ?? binding.name).getText(source) === "t")
            prefixes.set(binding.name.getText(source), prefix);
        }
    }
    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      ts.isArrowFunction(node.initializer)
    ) {
      const body = node.initializer.body;
      if (
        ts.isCallExpression(body) &&
        body.expression.getText(source) === "t"
      ) {
        const argument = body.arguments[0];
        if (argument && ts.isTemplateExpression(argument))
          prefixes.set(node.name.getText(source), argument.head.text);
      }
    }
    ts.forEachChild(node, findPrefixes);
  }
  findPrefixes(source);
  const calls: { key: string; location: string }[] = [];
  function literals(node: ts.Expression): string[] {
    if (ts.isStringLiteralLike(node)) return [node.text];
    if (ts.isConditionalExpression(node))
      return [...literals(node.whenTrue), ...literals(node.whenFalse)];
    if (ts.isTemplateExpression(node)) {
      let values = [node.head.text];
      for (const span of node.templateSpans) {
        const parts = literals(span.expression);
        if (!parts.length || parts.length * values.length > 200) return [];
        values = values.flatMap((value) =>
          parts.map((part) => value + part + span.literal.text),
        );
      }
      return values;
    }
    const type = checker.getTypeAtLocation(node);
    const types = type.isUnion() ? type.types : [type];
    if (
      types.every((value) => value.isStringLiteral() || value.isNumberLiteral())
    ) {
      return types.map((value) =>
        String((value as ts.StringLiteralType | ts.NumberLiteralType).value),
      );
    }
    return [];
  }
  function visit(node: ts.Node) {
    if (
      ts.isCallExpression(node) &&
      /^(t|tr|translate|label)$/.test(node.expression.getText(source))
    ) {
      const argument = node.arguments[0];
      const options = node.arguments[1];
      const returnsObject =
        options &&
        ts.isObjectLiteralExpression(options) &&
        options.properties.some(
          (item) =>
            ts.isPropertyAssignment(item) &&
            item.name.getText(source) === "returnObjects" &&
            item.initializer.kind === ts.SyntaxKind.TrueKeyword,
        );
      if (argument && !returnsObject)
        for (const value of literals(argument)) {
          const key =
            (prefixes.get(node.expression.getText(source)) ?? "") + value;
          if (key.includes("."))
            calls.push({
              key,
              location: `${relative(sourceRoot, file)}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`,
            });
        }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return calls;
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
      ...userNavigation.map(item => item.labelKey ?? `sidebar.userNavigation.${item.id}`),
    ];
    for (const language of languages) {
      expect(
        keys.filter((key) => !flat[language][key]),
        language,
      ).toEqual([]);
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

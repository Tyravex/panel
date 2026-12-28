import { readdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as ts from "typescript";
import { expect, it } from "vitest";

const sharedRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = resolve(sharedRoot, "..");

function productionFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = resolve(directory, entry.name);
    if (entry.isDirectory())
      return ["test", "__tests__", "locales"].includes(entry.name)
        ? []
        : productionFiles(file);
    return /\.tsx?$/.test(file) && !/\.(test|spec)\./.test(file) ? [file] : [];
  });
}

function dependencyViolations(root: string, forbidden: RegExp): string[] {
  const violations: string[] = [];
  for (const file of productionFiles(root)) {
    const source = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    function inspect(node: ts.Node) {
      const specifier =
        ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
          ? node.moduleSpecifier
          : ts.isCallExpression(node) &&
              (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
                node.expression.getText(source) === "require")
            ? node.arguments[0]
            : undefined;
      if (specifier && ts.isStringLiteralLike(specifier)) {
        const name = specifier.text;
        const target = name.startsWith("@/")
          ? resolve(sourceRoot, name.slice(2))
          : name.startsWith(".")
            ? resolve(dirname(file), name)
            : undefined;
        if (
          target &&
          forbidden.test(relative(sourceRoot, target).replaceAll("\\", "/"))
        ) {
          violations.push(`${relative(sourceRoot, file)} -> ${name}`);
        }
      }
      ts.forEachChild(node, inspect);
    }
    inspect(source);
  }
  return violations;
}

it("keeps shared production modules independent of higher frontend layers", () => {
  expect(
    dependencyViolations(
      sharedRoot,
      /^(app|pages|widgets|features|entities)(\/|$)/,
    ),
  ).toEqual([]);
});

it("keeps host features independent of application, page and widget composition", () => {
  expect(
    dependencyViolations(
      resolve(sourceRoot, "features"),
      /^(app|pages|widgets)(\/|$)/,
    ),
  ).toEqual([]);
});
it("keeps entity models independent of feature and application composition", () => {
  expect(
    dependencyViolations(
      resolve(sourceRoot, "entities"),
      /^(app|pages|widgets|features)(\/|$)/,
    ),
  ).toEqual([]);
});
it.each(["service-files", "artwork"])("keeps %s on the service entity interface instead of workspace internals", (feature) => {
  expect(dependencyViolations(resolve(sourceRoot, "features", feature), /^features\/services(\/|$)/)).toEqual([]);
});
it("keeps the DNS domain independent of administrative network composition", () => {
  expect(dependencyViolations(resolve(sourceRoot, "features/domains"), /^features\/admin-network(\/|$)/)).toEqual([]);
});

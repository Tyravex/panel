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

it("keeps shared production modules independent of higher frontend layers", () => {
  const violations: string[] = [];
  for (const file of productionFiles(sharedRoot)) {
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
          /^(app|pages|widgets|features|entities)(\/|$)/.test(
            relative(sourceRoot, target).replaceAll("\\", "/"),
          )
        ) {
          violations.push(`${relative(sharedRoot, file)} -> ${name}`);
        }
      }
      ts.forEachChild(node, inspect);
    }
    inspect(source);
  }
  expect(violations).toEqual([]);
});

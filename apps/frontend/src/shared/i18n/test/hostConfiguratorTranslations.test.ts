import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "vitest";
import * as ts from "typescript";

// Run with frontend dependencies; the dependency-free CI structure job has no TypeScript.
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../../..",
);
const walk = (directory: string): string[] =>
  fs
    .readdirSync(directory, { withFileTypes: true })
    .flatMap((item) =>
      item.isDirectory()
        ? item.name === "test"
          ? []
          : walk(path.join(directory, item.name))
        : [path.join(directory, item.name)],
    );
test("host installer error codes and phases have built-in translations instead of generic fallbacks", () => {
  const required = new Set<string>();
  for (const file of walk(
    path.join(root, "scripts/installation/configurator"),
  ).filter((file) => file.endsWith(".cjs"))) {
    const source = ts.createSourceFile(
      file,
      fs.readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    );
    function visit(node: ts.Node) {
      if (
        ts.isStringLiteralLike(node) &&
        /^[A-Z][A-Z_0-9]{4,}$/.test(node.text)
      ) {
        const parent = node.parent;
        if (
          ts.isPropertyAssignment(parent) &&
          parent.name.getText(source) === "code"
        )
          required.add("code_" + node.text);
        else if (
          ts.isPropertyAssignment(parent) &&
          parent.name.getText(source) === "phase"
        )
          required.add("phase_" + node.text);
        else if (
          ts.isNewExpression(parent) &&
          parent.expression.getText(source) === "Error"
        )
          required.add("code_" + node.text);
        else if (ts.isCallExpression(parent) && parent.arguments[0] === node) {
          if (parent.expression.getText(source) === "fault")
            required.add("code_" + node.text);
          else if (/(?:^|\.)phase$/.test(parent.expression.getText(source)))
            required.add("phase_" + node.text);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  assert.ok(required.has("code_NODE_22_12_REQUIRED"));
  for (const language of ["en", "pl"]) {
    const resources = JSON.parse(
      fs.readFileSync(
        path.join(
          root,
          `apps/frontend/src/shared/i18n/locales/${language}/hostSetup.json`,
        ),
        "utf8",
      ),
    ).hostSetup;
    for (const key of required)
      assert.ok(
        typeof resources[key] === "string" && resources[key].trim(),
        `${language}:${key}`,
      );
  }
});

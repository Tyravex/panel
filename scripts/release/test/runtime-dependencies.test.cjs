const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { builtinModules } = require("node:module");
const ts = require("typescript");

const root = path.resolve(__dirname, "../../..");
const builtins = new Set(
  builtinModules.map((name) => name.replace(/^node:/, "")),
);
function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (["test", "tests", "generated"].includes(entry.name)) return [];
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return files(target);
    return entry.isFile() &&
      /\.tsx?$/.test(entry.name) &&
      !/\.(?:d|spec|test)\.tsx?$/.test(entry.name)
      ? [target]
      : [];
  });
}
function packageName(specifier) {
  if (
    specifier.startsWith(".") ||
    specifier.startsWith("@/") ||
    specifier.startsWith("node:")
  )
    return null;
  const name = specifier.startsWith("@")
    ? specifier.split("/").slice(0, 2).join("/")
    : specifier.split("/")[0];
  return builtins.has(name) ? null : name;
}
test("backend runtime imports are declared as production dependencies", () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(root, "apps/backend/package.json"), "utf8"),
  );
  const missing = new Set();
  for (const file of files(path.join(root, "apps/backend/src"))) {
    const tree = ts.createSourceFile(
      file,
      fs.readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const check = (specifier) => {
      const name = packageName(specifier);
      if (name && !Object.hasOwn(manifest.dependencies, name))
        missing.add(
          `${name}: ${path.relative(root, file).replaceAll(path.sep, "/")}`,
        );
    };
    const visit = (node) => {
      if (
        ts.isImportDeclaration(node) &&
        ts.isStringLiteral(node.moduleSpecifier)
      ) {
        const clause = node.importClause;
        const named = clause?.namedBindings;
        const onlyTypes =
          clause?.isTypeOnly ||
          (!clause?.name &&
            named &&
            ts.isNamedImports(named) &&
            named.elements.length > 0 &&
            named.elements.every((entry) => entry.isTypeOnly));
        if (!onlyTypes) check(node.moduleSpecifier.text);
      } else if (
        ts.isExportDeclaration(node) &&
        !node.isTypeOnly &&
        node.moduleSpecifier &&
        ts.isStringLiteral(node.moduleSpecifier)
      ) {
        const onlyTypes =
          node.exportClause &&
          ts.isNamedExports(node.exportClause) &&
          node.exportClause.elements.length > 0 &&
          node.exportClause.elements.every((entry) => entry.isTypeOnly);
        if (!onlyTypes) check(node.moduleSpecifier.text);
      } else if (
        ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) &&
            node.expression.text === "require")) &&
        node.arguments.length === 1 &&
        ts.isStringLiteral(node.arguments[0])
      ) {
        check(node.arguments[0].text);
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }
  assert.deepEqual(
    [...missing].sort(),
    [],
    "Production-only installations must resolve every runtime import",
  );
});

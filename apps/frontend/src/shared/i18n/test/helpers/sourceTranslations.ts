import { readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as ts from "typescript";
const sourceRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

export function sourceFiles(directory: string): string[] {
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
export function staticTranslationCalls(
  file: string,
  program: ts.Program,
  includeBareKeys = false,
): { key: string; location: string }[] {
  // TypeScript can omit a TSX compatibility entry when a sibling TS entry has the
  // same basename. Audit that entry in its own program instead of skipping its keys.
  if (!program.getSourceFile(file))
    program = ts.createProgram([file], program.getCompilerOptions());
  const resolvedSource = program.getSourceFile(file);
  if (!resolvedSource) throw new Error(`Translation source is unavailable: ${file}`);
  const source: ts.SourceFile = resolvedSource;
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
      /^(t|tr|translate|label|i18n\.t)$/.test(node.expression.getText(source))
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
          if (includeBareKeys || key.includes("."))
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

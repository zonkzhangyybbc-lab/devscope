import ts from "typescript";
export type Files = Record<string, string>;
export type Link = { from: string; to: string; specifier: string };
export type SymbolInfo = { name: string; line: number };
export type Analysis = {
  paths: string[];
  links: Link[];
  unresolved: Link[];
  symbols: Record<string, SymbolInfo[]>;
};
export type TestCase = {
  id: string;
  file: string;
  name: string;
  status: string;
  duration: number | null;
  errors: string[];
};
export type Report = {
  cases: TestCase[];
  startTime: number | null;
  source: string;
  suiteFailures?: { file: string; message: string }[];
};
export type Requirement = {
  id: string;
  title: string;
  files: string[];
  tests: string[];
};
export type Log = { time: string; text: string };
export const normalize = (path: string) => {
  const parts: string[] = [];
  for (const part of path.replace(/\\/g, "/").split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return parts.join("/");
};
export function analyze(files: Files): Analysis {
  const paths = Object.keys(files)
    .filter((p) => /\.[cm]?[jt]sx?$/.test(p))
    .sort();
  const links: Link[] = [],
    unresolved: Link[] = [],
    symbols: Analysis["symbols"] = {};
  for (const path of paths) {
    const source = ts.createSourceFile(
      path,
      files[path],
      ts.ScriptTarget.Latest,
      true,
    );
    symbols[path] = [];
    const addImport = (specifier: string) => {
      const base = normalize(
        path.split("/").slice(0, -1).join("/") + "/" + specifier,
      );
      const stem = base.replace(/\.[cm]?jsx?$/, "");
      const candidates = [
        base,
        ...[
          ".ts",
          ".tsx",
          ".mts",
          ".cts",
          ".js",
          ".jsx",
          "/index.ts",
          "/index.tsx",
          "/index.js",
        ].map((ext) => stem + ext),
      ];
      const to = specifier.startsWith(".")
        ? candidates.find((candidate) => paths.includes(candidate))
        : undefined;
      const list = to ? links : unresolved;
      if (
        !list.some((link) => link.from === path && link.specifier === specifier)
      )
        list.push({ from: path, to: to ?? specifier, specifier });
    };
    const visit = (node: ts.Node) => {
      if (
        (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier &&
        ts.isStringLiteral(node.moduleSpecifier)
      )
        addImport(node.moduleSpecifier.text);
      if (
        ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) &&
            node.expression.text === "require")) &&
        node.arguments[0] &&
        ts.isStringLiteral(node.arguments[0])
      )
        addImport(node.arguments[0].text);
      if (
        ts.isImportEqualsDeclaration(node) &&
        ts.isExternalModuleReference(node.moduleReference) &&
        node.moduleReference.expression &&
        ts.isStringLiteral(node.moduleReference.expression)
      )
        addImport(node.moduleReference.expression.text);
      let name: ts.Node | undefined;
      if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node))
        name = node.name;
      if (
        ts.isVariableDeclaration(node) &&
        node.initializer &&
        (ts.isArrowFunction(node.initializer) ||
          ts.isFunctionExpression(node.initializer))
      )
        name = node.name;
      if (name)
        symbols[path].push({
          name: name.getText(source),
          line:
            source.getLineAndCharacterOfPosition(name.getStart(source)).line +
            1,
        });
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return { paths, links, unresolved, symbols };
}
export function parseReport(raw: unknown, source: string): Report {
  if (
    !raw ||
    typeof raw !== "object" ||
    !Array.isArray((raw as { testResults?: unknown }).testResults)
  )
    throw new Error("请选择有效的 Vitest JSON（包含 testResults）");
  const value = raw as {
    testResults: {
      name?: string;
      status?: string;
      message?: string;
      assertionResults?: {
        title?: string;
        fullName?: string;
        status?: string;
        duration?: number;
        failureMessages?: string[];
      }[];
    }[];
    startTime?: number;
  };
  const cases: TestCase[] = [];
  const suiteFailures: { file: string; message: string }[] = [];
  value.testResults.forEach((suite, i) => {
    if (!suite || !Array.isArray(suite.assertionResults))
      throw new Error("测试套件缺少 assertionResults");
    if (
      suite.status === "failed" &&
      typeof suite.message === "string" &&
      suite.message
    )
      suiteFailures.push({
        file: String(suite.name ?? ""),
        message: suite.message,
      });
    suite.assertionResults.forEach((test, j) => {
      if (!test || typeof test.status !== "string")
        throw new Error("测试项缺少 status");
      cases.push({
        id: `${suite.name ?? i}:${test.fullName ?? test.title ?? j}:${j}`,
        file: String(suite.name ?? ""),
        name: String(test.fullName ?? test.title ?? `Test ${j + 1}`),
        status: test.status,
        duration: typeof test.duration === "number" ? test.duration : null,
        errors: Array.isArray(test.failureMessages)
          ? test.failureMessages.map(String)
          : [],
      });
    });
  });
  return {
    cases,
    suiteFailures,
    startTime: typeof value.startTime === "number" ? value.startTime : null,
    source,
  };
}
export function compare(current: Files, baseline: Files) {
  return Array.from(
    new Set([...Object.keys(current), ...Object.keys(baseline)]),
  )
    .sort()
    .flatMap((path) =>
      current[path] === baseline[path]
        ? []
        : [
            {
              path,
              status: !(path in baseline)
                ? "新增"
                : !(path in current)
                  ? "删除"
                  : "修改",
            },
          ],
    );
}
export function summarize(report: Report | null) {
  const cases = report?.cases ?? [];
  return {
    total: cases.length,
    passed: cases.filter((c) => c.status === "passed").length,
    failed: cases.filter((c) => c.status === "failed").length,
    other: cases.filter((c) => !["passed", "failed"].includes(c.status)).length,
  };
}

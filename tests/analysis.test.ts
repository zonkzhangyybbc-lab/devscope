import { describe, expect, it } from "vitest";
import { analyze, compare, parseReport, summarize } from "../src/analysis";
describe("project analysis", () => {
  it("resolves relative imports and finds functions", () => {
    const result = analyze({
      "src/a.ts": "import { b } from './b.js'; export const a=()=>b();",
      "src/b.ts": "export function b() { return 1; }",
    });
    expect(result.links).toEqual([
      { from: "src/a.ts", to: "src/b.ts", specifier: "./b.js" },
    ]);
    expect(result.symbols["src/b.ts"][0].name).toBe("b");
  });
  it("keeps external imports explicit", () =>
    expect(analyze({ "x.ts": "import 'react';" }).unresolved[0].specifier).toBe(
      "react",
    ));
  it("compares added, removed and modified files", () =>
    expect(
      compare({ a: "new", b: "added" }, { a: "old", c: "removed" }).map(
        (x) => x.status,
      ),
    ).toEqual(["修改", "新增", "删除"]));
  it("parses assertions without inventing timing", () => {
    const report = parseReport(
      {
        testResults: [
          {
            name: "a.ts",
            assertionResults: [
              { title: "works", status: "passed" },
              {
                title: "breaks",
                status: "failed",
                duration: 10,
                failureMessages: ["failure"],
              },
            ],
          },
        ],
      },
      "test",
    );
    expect(summarize(report)).toEqual({
      total: 2,
      passed: 1,
      failed: 1,
      other: 0,
    });
    expect(report.cases[0].duration).toBeNull();
    expect(report.cases[1].errors).toEqual(["failure"]);
  });
  it("rejects malformed reports", () =>
    expect(() => parseReport({}, "test")).toThrow());
});

import { test, expect } from "@playwright/test";
import { resolve } from "node:path";
test("example workspace, graph, report, and requirements", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "项目总览" })).toBeVisible();
  await page.getByRole("button", { name: "加载示例项目", exact: true }).click();
  await expect(page.getByText("3/3", { exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/overview.png" });
  await page.getByRole("button", { name: "代码结构" }).click();
  await expect(page.getByRole("heading", { name: "模块依赖" })).toBeVisible();
  await page
    .locator(".react-flow__node")
    .filter({ hasText: "energy.ts" })
    .first()
    .click();
  await expect(page.locator(".editor-panel h2")).toContainText("energy.ts");
  await expect(page.locator(".monaco-editor").first()).toBeVisible();
  await page.getByRole("button", { name: "变更审查" }).click();
  await expect(page.getByText("基线 → 当前")).toBeVisible();
  await expect(page.locator(".monaco-diff-editor")).toBeVisible();
  await page.getByRole("button", { name: "测试报告", exact: true }).click();
  await expect(page.getByRole("heading", { name: "测试用例" })).toBeVisible();
  await expect(
    page.getByText("Energy model calculates kinetic energy"),
  ).toBeVisible();
  await page.getByRole("button", { name: "需求管理" }).click();
  await page.getByPlaceholder("输入需求标题").fill("E2E trace");
  await page.getByRole("button", { name: "添加需求" }).click();
  await expect(page.getByRole("heading", { name: "E2E trace" })).toBeVisible();
});
test("local directory, baseline, imported report and report export", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "项目总览" })).toBeVisible();
  await page
    .locator('input[aria-label="导入项目目录"]')
    .setInputFiles(resolve("example"));
  await expect(page.getByRole("heading", { name: "代码结构" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "src/energy.ts" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "变更审查" }).click();
  await page
    .locator('input[aria-label="导入基线目录"]')
    .setInputFiles(resolve("example"));
  await expect(page.getByText("未检测到文件变更。")).toBeVisible();
  await page
    .locator('input[aria-label="导入测试报告文件"]')
    .setInputFiles({
      name: "failure.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          testResults: [
            {
              name: "example.test.ts",
              assertionResults: [
                {
                  title: "broken assertion",
                  status: "failed",
                  duration: 5,
                  failureMessages: ["expected 2, received 1"],
                },
              ],
            },
          ],
        }),
      ),
    });
  await expect(page.getByText("broken assertion")).toBeVisible();
  await page.getByText("查看错误").click();
  await expect(page.getByText("expected 2, received 1")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "JSON", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("devscope-report.json");
});

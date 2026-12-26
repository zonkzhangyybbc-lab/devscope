# 测试记录

## 实际验证

| 项目 | 命令 | 实际结果 |
|---|---|---|
| 内置 Energy Lab | `npm run test:example` | 3 个真实 Vitest 断言全部通过，报告 `example/vitest-report.json` |
| 单元与示例测试 | `npm test` | 2 个测试文件，8 个断言全部通过 |
| 浏览器 E2E | `$env:PW_CHANNEL='chrome'; npm run test:e2e` | 2 个 Playwright 测试通过（本机 Chrome） |
| 生产构建 | `npm run build` | TypeScript 类型检查与 Vite 构建成功 |

实际 E2E 覆盖项目总览、React Flow 点击定位、Monaco 源码与 Diff、内置报告、需求新增、本地目录导入、基线导入与无变化状态、故意构造的失败报告解析、错误详情以及 JSON 导出下载。构造报告只用作测试输入，不进入产品内置实际测试结果。

## 复现

```bash
npm ci
npm run test:example
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

本机使用已有 Chrome 时可在 PowerShell 设置 `$env:PW_CHANNEL='chrome'` 后执行 E2E。Playwright 截图位于 `test-results/overview.png`（重新运行测试即可生成）。生产构建存在大 chunk 警告，来自 TypeScript Compiler API 和 Monaco，不影响生成构建。覆盖率未采集；PhysLab AI 的真实案例素材未提供。

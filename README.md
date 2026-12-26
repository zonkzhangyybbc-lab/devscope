# DevScope

[在线 Demo](https://zonkzhangyybbc-lab.github.io/devscope/) · [GitHub](https://github.com/zonkzhangyybbc-lab/devscope) · [PhysLab AI](https://github.com/zonkzhangyybbc-lab/physlab-ai)

真实案例已有 130/130 项单测通过，7/7 项需求关联，语句覆盖率 35.9%，分支覆盖率 92.5%。

面向 AI 辅助开发的本地工程分析与质量验证工作台。MVP 使用 React、TypeScript、Vite、shadcn/ui 组件模式、Monaco Editor、React Flow、Vitest 和 Playwright。

## 快速开始

需要 Node.js 22+ 和 npm。进入本目录运行：

```bash
npm ci
npm run test:example
npm run dev
```

打开终端显示的本地地址（默认 http://127.0.0.1:5173）。内置 Energy Lab 是用于演示工程质量流程的独立示例，包含真实 TypeScript 源码和实际执行的 Vitest 报告。

## MVP 操作路径

1. 点击「导入项目」选择本地目录（浏览器授予目录读取权限）。应用扫描 TypeScript、JavaScript 及项目配置，忽略常见依赖与构建目录，跳过单文件超过 2MB 的源文件。
2. 打开「代码结构」，查看 AST 函数清单和 import 依赖图，点击节点或函数定位 Monaco 源代码。
3. 打开「变更审查」，导入同一项目的历史目录，查看新增、删除、修改与 Monaco Diff。
4. 在本地可信的项目环境中运行 Vitest JSON reporter，然后「测试报告」导入 JSON。DevScope 只解析报告。
5. 在「需求管理」增加需求并勾选关联文件及测试；在「AI 开发日志」记录真实事件或导入日志。
6. 点击 Markdown 或 JSON 导出质量报告。

## PhysLab AI 案例导入

使用「导入案例」选择 JSON 包。`name` 和 `files` 必填，`baseline`、`vitestReport`、`requirements` 和 `logs` 可选。`files`/`baseline` 为项目相对路径到完整文件文本的对象。扫描保存原始报告文件，案例中的套件路径会规范为项目相对路径。需求 `tests` 使用报告内用例 ID。

```json
{
  "name": "PhysLab AI",
  "files": {"src/index.ts": "export const pi = 3.14159;"},
  "baseline": {"src/index.ts": "export const pi = 3.14;"},
  "logs": [{"time": "2026-01-01T10:00:00Z", "text": "请替换为实际开发日志"}],
  "requirements": []
}
```

以上为格式示意。请使用 PhysLab AI 的真实文件、基线、日志及真实报告。真实案例快照已随项目发布，可通过侧栏直接加载。

## 验证与部署

```bash
npm test
npm run test:example
npm run build
npx playwright install chromium
npm run test:e2e
npm run preview
```

- [产品需求文档](docs/PRD.md)
- [架构说明](docs/ARCHITECTURE.md)
- [部署指南](docs/DEPLOYMENT.md)
- [测试记录](docs/TESTING.md)
- [许可证](LICENSE) 与 [第三方许可证](docs/LICENSES.md)

### 边界

内置示例测试通过本地 CLI 执行；上传代码仅在浏览器内解析，不执行。测试总数取自导入报告中的断言，未采集覆盖率时报告为 null。模块分析支持相对路径、常见扩展名、目录 index、静态 import/export、字面量 import() 和 require()；外部包、tsconfig 路径别名及无法解析的引用列为外部或未解析。工作区存储于浏览器 localStorage，容量不足时保留当前内存会话。报告来源和实际执行方式始终显示。

## 真实项目质量追踪与发布

- 本地 CLI 扫描优先读取目标项目的 docs/requirements.json，测试 ID 使用项目相对路径；Git 基线通过 --base 指定，默认 HEAD。
- [关键技术决策](docs/DECISION_LOG.md) · [部署指南](docs/DEPLOYMENT.md)
- GitHub Pages 工作流由 main 分支触发，单测通过后构建静态站点。


- 在侧栏点击「加载 PhysLab 实测案例」可直接查看真实 130 项测试、7 项需求的关联和 Git 基线。快照来自实际 DevScope 扫描，覆盖率原始汇总见 [physlab-coverage-summary.json](public/physlab-coverage-summary.json)。


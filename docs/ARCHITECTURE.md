# 架构说明

```mermaid
flowchart LR
  A[本地目录 文件选择器] --> B[Files 路径到源码]
  C[历史目录] --> D[基线]
  E[Vitest JSON] --> F[报告解析]
  G[案例 JSON / 开发日志] --> H[工作区状态]
  B --> I[TypeScript AST]
  I --> J[React Flow 依赖图]
  I --> K[Monaco 源码与函数定位]
  B --> L[文件差异]
  D --> L
  L --> M[Monaco Diff]
  F --> H
  I --> H
  H --> N[追踪关系]
  H --> O[Markdown / JSON]
  H --> P[浏览器 localStorage]
  Q[本地内置 Vitest CLI] --> E
```

React 负责视图和工作区状态，`src/analysis.ts` 为纯数据分析与报告适配层，`src/example.ts` 将可信示例源码以原始文本打包。Monaco 使用 Vite 打包的 Worker，不依赖 CDN；React Flow 只绘制已解析内部关系。`src/components/button.tsx` 采用 shadcn/ui 的 Radix Slot、clsx 与 tailwind-merge 组件组合方式。

分析采用 TypeScript createSourceFile AST 遍历，不创建可执行模块或执行用户源码；导入关系仅根据本地候选路径解析。图布局按文件排列，边表示引用方到被引用方。JSON 报告中的 assertionResults 为真实测试用例来源，未知耗时保留 null。

工作区为单项目状态，历史快照与当前项目分离；导入新项目重置关联、基线、测试和日志。快照由浏览器目录选择器读取。测试命令只提供仓库内固定示例，任意导入代码未连接服务器运行功能。

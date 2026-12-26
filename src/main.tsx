import React, { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  type Node,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import Editor, { DiffEditor, loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import TSWorker from "monaco-editor/esm/vs/language/typescript/ts.worker?worker";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpRight,
  BookOpen,
  Braces,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  Code2,
  FileCode2,
  Files as FilesIcon,
  GitCompare,
  GitFork,
  LayoutDashboard,
  ListChecks,
  Plus,
  Terminal,
  Upload,
  X,
} from "lucide-react";
import {
  analyze,
  compare,
  normalize,
  parseReport,
  summarize,
  type Files,
  type Log,
  type Report,
  type Requirement,
} from "./analysis";
import { quality, qualityMarkdown, pct, parseCoverage, type Coverage } from "./quality";
import { exampleBaseline, exampleFiles } from "./example";
import { Button } from "./components/button";
import "./style.css";
loader.config({ monaco });
self.MonacoEnvironment = {
  getWorker: (_id, label) =>
    label === "typescript" || label === "javascript"
      ? new TSWorker()
      : new EditorWorker(),
};
const exampleReports = import.meta.glob("../example/vitest-report.json", {
  eager: true,
  import: "default",
});
const demoReport = exampleReports["../example/vitest-report.json"];
const nav = [
  ["overview", "项目总览", LayoutDashboard],
  ["requirements", "需求管理", ClipboardList],
  ["code", "代码结构", GitFork],
  ["diff", "变更审查", GitCompare],
  ["tests", "测试报告", ListChecks],
  ["logs", "AI 开发日志", Terminal],
] as const;
type Page = (typeof nav)[number][0];
type Workspace = {
  name: string;
  files: Files;
  baseline: Files | null;
  report: Report | null;
  requirements: Requirement[];
  logs: Log[];
  coverage?: Coverage | null;
  gitStatus?: string;
  gitDiff?: string | null;
};
function demo(): Workspace {
  const report = demoReport
    ? parseReport(demoReport, "内置示例 · Vitest 实测报告")
    : null;
  return {
    name: "Energy Lab · 示例项目",
    files: exampleFiles,
    baseline: exampleBaseline,
    report,
    requirements: [
      {
        id: "REQ-001",
        title: "计算动能并处理负质量",
        files: ["src/energy.ts"],
        tests:
          report?.cases
            .filter(
              (c) =>
                c.name.includes("kinetic energy") ||
                c.name.includes("negative mass"),
            )
            .map((c) => c.id) ?? [],
      },
      {
        id: "REQ-002",
        title: "生成模拟结果与格式化标签",
        files: ["src/simulation.ts"],
        tests:
          report?.cases
            .filter((c) => c.name.includes("formats simulation"))
            .map((c) => c.id) ?? [],
      },
    ],
    logs: [],
  };
}
const scanned = import.meta.glob("../scan-results/project.json", { eager: true, import: "default" })["../scan-results/project.json"] as any;
function load(): Workspace {
  try {
    const value = localStorage.getItem("devscope-v2");
    if (value) return JSON.parse(value);
  } catch {}
  if (scanned) return {...scanned, report: scanned.vitestReport ? parseReport(scanned.vitestReport, "Scanned Vitest report") : null};
  return demo();
}
const fileInputProps = {
  multiple: true,
  webkitdirectory: "",
  directory: "",
} as React.InputHTMLAttributes<HTMLInputElement>;
function App() {
  const [workspace, setWorkspace] = useState<Workspace>(load),
    [page, setPage] = useState<Page>("overview"),
    [selected, setSelected] = useState("src/energy.ts"),
    [line, setLine] = useState(1),
    [message, setMessage] = useState(""),
    [reqTitle, setReqTitle] = useState(""),
    [logText, setLogText] = useState(""),
    [filter, setFilter] = useState("all"),
    [graphEditor, setGraphEditor] = useState(true),
    [search, setSearch] = useState("");
  const currentInput = useRef<HTMLInputElement>(null),
    baselineInput = useRef<HTMLInputElement>(null),
    reportInput = useRef<HTMLInputElement>(null),
    caseInput = useRef<HTMLInputElement>(null),
    logInput = useRef<HTMLInputElement>(null), coverageInput = useRef<HTMLInputElement>(null);
  const model = useMemo(() => analyze(workspace.files), [workspace.files]),
    changes = useMemo(
      () =>
        workspace.baseline ? compare(workspace.files, workspace.baseline) : [],
      [workspace.files, workspace.baseline],
    ),
    counts = summarize(workspace.report);
  const gate = quality(workspace.files, model, workspace.requirements, workspace.report, workspace.coverage ?? null, workspace.baseline ? changes : null);
  const activeFile =
    selected in workspace.files ||
    (workspace.baseline && selected in workspace.baseline)
      ? selected
      : (model.paths[0] ?? "");
  const update = (patch: Partial<Workspace>) =>
    setWorkspace((previous) => {
      const next = { ...previous, ...patch };
      try {
        localStorage.setItem("devscope-v2", JSON.stringify(next));
      } catch {
        setMessage("本地存储容量不足，本次修改仍在当前会话中。");
      }
      return next;
    });
  const choose = (path: string, target: Page = "code", at = 1) => {
    setSelected(path);
    setLine(at);
    setPage(target);
    setGraphEditor(true);
  };
  async function importFolder(
    event: React.ChangeEvent<HTMLInputElement>,
    baseline = false,
  ) {
    try {
      const entries = Array.from(event.target.files ?? []);
      if (!entries.length) return;
      const files: Files = {};
      const root = entries[0].webkitRelativePath.split("/")[0];
      for (const file of entries) {
        const relative = normalize(
          file.webkitRelativePath.split("/").slice(1).join("/") || file.name,
        );
        if (
          /(^|\/)(node_modules|\.git|dist|coverage|\.next)(\/|$)/.test(relative)
        )
          continue;
        if (
          !/\.[cm]?[jt]sx?$/.test(relative) &&
          !/(^|\/)(package|tsconfig)\.json$/.test(relative)
        )
          continue;
        if (file.size > 2_000_000) continue;
        files[relative] = await file.text();
      }
      if (!Object.keys(files).length) throw Error("未找到受支持的源文件");
      if (baseline) {
        update({ baseline: files });
        setPage("diff");
      } else {
        update({
          name: root || "本地项目",
          files,
          baseline: null,
          report: null,
          coverage: null, gitStatus: undefined, gitDiff: null,
          requirements: [],
          logs: [],
        });
        setSelected(Object.keys(files)[0]);
        setPage("code");
      }
      setMessage(`已导入 ${Object.keys(files).length} 个文件`);
    } catch (error) {
      setMessage(String(error));
    } finally {
      event.target.value = "";
    }
  }
  function applyCase(raw: any, source: string) {
    const validFiles = (obj: unknown): obj is Files =>
      !!obj &&
      typeof obj === "object" &&
      !Array.isArray(obj) &&
      Object.values(obj).every((v) => typeof v === "string");
    if (
      !raw ||
      typeof raw.name !== "string" ||
      !validFiles(raw.files) ||
      (raw.baseline != null && !validFiles(raw.baseline))
    )
      throw Error("案例需要 name、files 和可选 baseline");
    if (raw.logs && !Array.isArray(raw.logs))
      throw Error("logs 必须为数组");
    if (
      raw.logs &&
      !raw.logs.every(
        (l: Log) =>
          typeof l.time === "string" && typeof l.text === "string",
      )
    )
      throw Error("日志格式无效");
    if (
      raw.requirements &&
      (!Array.isArray(raw.requirements) ||
        !raw.requirements.every(
          (r: Requirement) =>
            typeof r.id === "string" &&
            typeof r.title === "string" &&
            Array.isArray(r.files) &&
            Array.isArray(r.tests) &&
            [...r.files, ...r.tests].every((x) => typeof x === "string"),
        ))
    )
      throw Error("追踪关系格式无效");
    update({
      name: raw.name,
      files: raw.files,
      baseline: raw.baseline ?? null,
      report: raw.vitestReport
        ? parseReport(raw.vitestReport, source)
        : null,
      coverage: raw.coverage ?? null, gitStatus: raw.gitStatus, gitDiff: raw.gitDiff ?? null,
      requirements: raw.requirements ?? [],
      logs: raw.logs ?? [],
    });
    setPage("overview");
  }
  async function loadPhysLab() {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}physlab-case.json`);
      if (!response.ok) throw Error("PhysLab 案例加载失败");
      applyCase(await response.json(), "内置真实案例 · PhysLab AI Vitest 实测报告");
      setMessage("已加载 PhysLab AI 实测案例");
    } catch (error) {
      setMessage(String(error));
    }
  }
  async function importJSON(
    event: React.ChangeEvent<HTMLInputElement>,
    kind: "report" | "case" | "logs" | "coverage",
  ) {
    try {
      const file = event.target.files?.[0];
      if (!file) return;
      const raw = JSON.parse(await file.text());
      if (kind === "coverage") {
        update({coverage:parseCoverage(raw, file.name)});setPage("tests");
      } else if (kind === "report") {
        update({ report: parseReport(raw, `本地导入 · ${file.name}`) });
        setPage("tests");
      } else if (kind === "logs") {
        if (
          !Array.isArray(raw) ||
          !raw.every(
            (l: Log) =>
              typeof l.time === "string" && typeof l.text === "string",
          )
        )
          throw Error("日志格式需要 [{time,text}]");
        update({ logs: [...workspace.logs, ...raw] });
        setPage("logs");
      } else {
        applyCase(raw, `案例导入 · ${file.name}`);
      }
      setMessage("导入成功");
    } catch (error) {
      setMessage(String(error));
    } finally {
      event.target.value = "";
    }
  }
  function download(format: "md" | "json") {
    const data = {
      project: workspace.name,
      generatedAt: new Date().toISOString(),
      analysis: model,
      changes: workspace.baseline ? changes : null,
      tests: workspace.report,
      testSummary: workspace.report ? counts : null,
      requirements: workspace.requirements,
      logs: workspace.logs,
      coverage: workspace.coverage ?? null, quality: gate, gitStatus: workspace.gitStatus, gitDiff: workspace.gitDiff,
    };
    const md = `${qualityMarkdown(gate, workspace.coverage ?? null)}\n# ${workspace.name} 工程质量报告\n\n生成时间：${data.generatedAt}\n\n## 代码分析\n${model.paths.length} 个源文件，${model.links.length} 条解析出的内部依赖，${model.unresolved.length} 条未解析或外部依赖。\n\n${model.paths.map((p) => `- ${p}: ${model.symbols[p].map((s) => s.name).join(", ")}`).join("\n")}\n\n## 变更\n${workspace.baseline ? changes.map((c) => `- ${c.status} ${c.path}`).join("\n") || "无变化" : "未导入基线"}\n\n## 测试\n${workspace.report ? `${workspace.report.source}\n通过 ${counts.passed} / 失败 ${counts.failed} / 其他 ${counts.other}\n${workspace.report.cases.map((c) => `- ${c.status} ${c.name} (${c.duration ?? "未知"} ms) ${c.errors.join(" ")}`).join("\n")}` : "未导入报告"}\n\n## 需求追踪\n${workspace.requirements.map((r) => `- ${r.id} ${r.title} | 文件：${r.files.join(", ")} | 测试：${r.tests.join(", ")}`).join("\n")}\n\n## 开发日志\n${workspace.logs.map((l) => `- ${l.time} ${l.text}`).join("\n")}\n`;
    const url = URL.createObjectURL(
      new Blob([format === "json" ? JSON.stringify(data, null, 2) : md], {
        type: "text/plain;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `devscope-report.${format}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const cards = [["Requirement trace coverage",pct(gate.requirementPct)],["Test pass rate",pct(gate.testPct)],["Risk notices",gate.risks.length],["Changed files",gate.changeCount??"N/A"]];
  const qualityPanel = <section className="panel padded"><h2>Quality gates / 质量门禁</h2><p>Statements {pct(workspace.coverage?.total.statements.pct)} / Branches {pct(workspace.coverage?.total.branches.pct)} / {workspace.coverage?.source ?? "Coverage unavailable"}</p>{workspace.gitStatus && <p>{workspace.gitStatus}</p>}{gate.risks.map(r=><div className="data-row" key={r.kind+r.item}><span><b>{r.kind}</b> {r.item}</span><span>{r.detail}</span></div>)}</section>;
  const nodes: Node[] = model.paths.map((path, index) => ({
    id: path,
    position: { x: (index % 3) * 240, y: Math.floor(index / 3) * 115 },
    data: {
      label: (
        <div className="graph-label">
          <FileCode2 size={16} />
          <span>
            <strong>{path.split("/").pop()}</strong>
            <small>{path}</small>
          </span>
        </div>
      ),
    },
    className: path === activeFile ? "active-node" : "",
    style: { width: 210 },
    type: "default",
  }));
  const edges: Edge[] = model.links.map((link, index) => ({
    id: String(index),
    source: link.from,
    target: link.to,
    animated: link.from === activeFile,
    markerEnd: { type: "arrowclosed" as const },
    style: { stroke: "#6884ae" },
  }));
  const stats = [
    {
      label: "源代码文件",
      value: model.paths.length,
      icon: FileCode2,
      detail: "由 TypeScript AST 解析",
      tone: "blue",
    },
    {
      label: "模块依赖",
      value: model.links.length,
      icon: GitFork,
      detail: `${model.unresolved.length} 条外部或未解析`,
      tone: "purple",
    },
    {
      label: "变更文件",
      value: workspace.baseline ? changes.length : "—",
      icon: GitCompare,
      detail: workspace.baseline ? "基于已导入快照" : "等待导入基线",
      tone: "orange",
    },
    {
      label: "测试通过",
      value: workspace.report ? `${counts.passed}/${counts.total}` : "—",
      icon: CheckCircle2,
      detail: workspace.report
        ? `${counts.failed} 失败 · 报告数据`
        : "等待导入报告",
      tone: "green",
    },
  ];
  const graph = (
    <div className="graph">
      <ReactFlow
        key={model.paths.join("|")}
        nodes={nodes}
        edges={edges}
        onNodeClick={(_, node) => choose(node.id)}
        fitView
        nodesDraggable={false}
      >
        <Background color="#dbe3ef" gap={20} />
        <Controls />
        <MiniMap pannable zoomable nodeColor="#b7c9eb" />
      </ReactFlow>
    </div>
  );
  const reportRows =
    workspace.report?.cases.filter(
      (c) => filter === "all" || c.status === filter,
    ) ?? [];
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Braces size={25} />
          </div>
          <div>
            DevScope<span>ENGINEERING WORKBENCH</span>
          </div>
        </div>
        <div className="project-caption">当前工作区</div>
        <div className="project-chip">
          <span className="project-icon">
            <Code2 size={18} />
          </span>
          <span>
            <strong>{workspace.name}</strong>
            <small>TypeScript 项目</small>
          </span>
          <ChevronDown size={15} />
        </div>
        <div className="nav-caption">工程工作台</div>
        <nav>
          {nav.map(([id, label, Icon]) => (
            <button
              key={id}
              className={page === id ? "nav-item selected" : "nav-item"}
              onClick={() => setPage(id)}
            >
              <Icon size={18} />
              {label}
              {page === id && <span className="nav-indicator" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-status">
            <span /> 本地分析模式
          </div>
          <button
            className="nav-item"
            onClick={() => {
              setWorkspace(demo());
              try {
                localStorage.removeItem("devscope-v2");
              } catch {}
              setPage("overview");
              setSelected("src/energy.ts");
              setMessage("已加载内置示例");
            }}
          >
            <BookOpen size={17} />
            加载示例项目
          </button>
          <button className="nav-item" onClick={loadPhysLab}>
            <BookOpen size={17} />
            加载 PhysLab 实测案例
          </button>
          <div className="version">DevScope / v0.1.0</div>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <div className="breadcrumb">
            工作台 <ChevronRight size={15} />{" "}
            <strong>{nav.find((item) => item[0] === page)?.[1]}</strong>
          </div>
          <div className="top-actions">
            <span className="privacy">
              <span /> 本地数据
            </span>
            <Button onClick={() => caseInput.current?.click()}>
              <Upload size={15} /> 导入案例
            </Button>
            <Button
              className="primary"
              onClick={() => currentInput.current?.click()}
            >
              <Plus size={17} /> 导入项目
            </Button>
          </div>
        </header>
        <div className="content">
          <div className="heading">
            <div>
              <div className="eyebrow">PROJECT WORKSPACE</div>
              <h1>{nav.find((item) => item[0] === page)?.[1]}</h1>
              <p>
                {
                  {
                    overview: "从真实代码结构到测试验证，掌握项目的工程质量。",
                    requirements:
                      "建立需求、代码与实际测试用例之间可维护的追踪关系。",
                    code: "浏览源文件、解析函数以及交互式模块依赖关系。",
                    diff: "比较当前源代码与已导入的历史快照。",
                    tests: "查看真实 Vitest JSON 报告中的断言结果与失败信息。",
                    logs: "记录和导入 AI 辅助开发过程中的真实活动。",
                  }[page]
                }
              </p>
            </div>
            <div className="heading-actions">
              <Button onClick={() => download("md")}>
                <ArrowDownToLine size={16} /> Markdown
              </Button>
              <Button onClick={() => download("json")}>
                <ArrowDownToLine size={16} /> JSON
              </Button>
            </div>
          </div>
          {message && (
            <div role="status" className="notice">
              {message}
              <button aria-label="关闭消息" onClick={() => setMessage("")}>
                <X size={17} />
              </button>
            </div>
          )}
          {page === "overview" && (
            <>
              <div className="metrics">{cards.map(([label,value])=><div className="metric" key={label}><div className="metric-top">{label}</div><strong>{value}</strong></div>)}</div>{qualityPanel}
              <div className="metrics">
                {stats.map(({ label, value, icon: Icon, detail, tone }) => (
                  <div className="metric" key={label}>
                    <div className="metric-top">
                      <span>{label}</span>
                      <span className={`metric-icon ${tone}`}>
                        <Icon size={19} />
                      </span>
                    </div>
                    <strong>{value}</strong>
                    <small>{detail}</small>
                  </div>
                ))}
              </div>
              <div className="overview-grid">
                <section className="panel graph-panel">
                  <div className="panel-header">
                    <div>
                      <h2>模块依赖图</h2>
                      <p>内部 import 关系 · 点击节点查看代码</p>
                    </div>
                    <Button onClick={() => setPage("code")}>
                      查看结构 <ArrowUpRight size={15} />
                    </Button>
                  </div>
                  {graph}
                  <div className="panel-foot">
                    <span>
                      <i /> {model.paths.length} 个模块
                    </span>
                    <span>{model.links.length} 条内部依赖</span>
                  </div>
                </section>
                <section className="panel health-panel">
                  <div className="panel-header">
                    <div>
                      <h2>测试验证</h2>
                      <p>
                        {workspace.report
                          ? workspace.report.source
                          : "等待提供测试报告"}
                      </p>
                    </div>
                    <Activity size={20} />
                  </div>
                  <div className="test-gauge">
                    <div
                      className="ring"
                      style={{
                        background:
                          workspace.report && counts.total
                            ? `conic-gradient(#21a179 ${(counts.passed / counts.total) * 100}%, #eb6565 0 ${((counts.passed + counts.failed) / counts.total) * 100}%, #e9edf4 0)`
                            : "#e9edf4",
                      }}
                    >
                      <div>
                        <strong>
                          {workspace.report && counts.total
                            ? Math.round((counts.passed / counts.total) * 100) +
                              "%"
                            : "—"}
                        </strong>
                        <small>通过率</small>
                      </div>
                    </div>
                  </div>
                  <div className="test-legend">
                    <span>
                      <i className="green-dot" />
                      通过 <b>{counts.passed}</b>
                    </span>
                    <span>
                      <i className="red-dot" />
                      失败 <b>{counts.failed}</b>
                    </span>
                    <span>
                      <i className="gray-dot" />
                      其他 <b>{counts.other}</b>
                    </span>
                  </div>
                  <Button className="wide" onClick={() => setPage("tests")}>
                    查看测试报告 <ChevronRight size={15} />
                  </Button>
                </section>
              </div>
              <section className="panel workflow">
                <div className="panel-header">
                  <div>
                    <h2>工程追踪</h2>
                    <p>需求、实现和验证的关联状态</p>
                  </div>
                  <Button onClick={() => setPage("requirements")}>
                    管理关联 <ArrowUpRight size={15} />
                  </Button>
                </div>
                <div className="workflow-grid">
                  <div>
                    <ClipboardList size={22} />
                    <span>
                      需求<strong>{workspace.requirements.length} 项</strong>
                    </span>
                  </div>
                  <ChevronRight />
                  <div>
                    <FilesIcon size={22} />
                    <span>
                      已关联文件
                      <strong>
                        {
                          new Set(
                            workspace.requirements.flatMap((r) => r.files),
                          ).size
                        }{" "}
                        个
                      </strong>
                    </span>
                  </div>
                  <ChevronRight />
                  <div>
                    <CheckCircle2 size={22} />
                    <span>
                      已关联测试
                      <strong>
                        {
                          new Set(
                            workspace.requirements.flatMap((r) => r.tests),
                          ).size
                        }{" "}
                        项
                      </strong>
                    </span>
                  </div>
                </div>
              </section>
            </>
          )}
          {page === "code" && (
            <div className="code-layout">
              <section className="panel file-panel">
                <div className="panel-header">
                  <h2>项目文件</h2>
                  <span className="badge">{model.paths.length}</span>
                </div>
                <input
                  className="search"
                  placeholder="搜索文件..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {model.paths
                  .filter((p) => p.includes(search))
                  .map((path) => (
                    <button
                      key={path}
                      className={`file-row ${activeFile === path ? "active" : ""}`}
                      onClick={() => choose(path)}
                    >
                      <FileCode2 size={16} />
                      {path}
                    </button>
                  ))}
                <div className="section-label">函数与方法</div>
                {(model.symbols[activeFile] ?? []).map((s, i) => (
                  <button
                    className="file-row"
                    key={i}
                    onClick={() => {
                      setLine(s.line);
                      choose(activeFile, "code", s.line);
                    }}
                  >
                    <Braces size={15} />
                    {s.name}
                    <small>:{s.line}</small>
                  </button>
                ))}
              </section>
              <div className="code-main">
                <section className="panel">
                  <div className="panel-header">
                    <h2>模块依赖</h2>
                    <Button onClick={() => setGraphEditor(!graphEditor)}>
                      {graphEditor ? "隐藏编辑器" : "显示编辑器"}
                    </Button>
                  </div>
                  {graph}
                </section>
                {graphEditor && (
                  <section className="panel editor-panel">
                    <div className="panel-header">
                      <h2>
                        <Code2 size={17} /> {activeFile || "请选择文件"}
                      </h2>
                      <span className="badge">只读</span>
                    </div>
                    <Editor
                      key={activeFile + ":" + line}
                      height="370px"
                      language={
                        /\.jsx?$/.test(activeFile) ? "javascript" : "typescript"
                      }
                      value={workspace.files[activeFile] ?? ""}
                      theme="vs"
                      options={{
                        readOnly: true,
                        minimap: { enabled: false },
                        fontSize: 13,
                        scrollBeyondLastLine: false,
                      }}
                      onMount={(editor) => {
                        editor.revealLineInCenter(line);
                        editor.setPosition({ lineNumber: line, column: 1 });
                      }}
                    />
                  </section>
                )}
                <section className="panel padded">
                  <h2>外部与未解析引用</h2>
                  {model.unresolved.length ? (
                    model.unresolved.map((l, i) => (
                      <div className="data-row" key={i}>
                        <span>{l.from}</span>
                        <code>{l.specifier}</code>
                      </div>
                    ))
                  ) : (
                    <p>无外部或未解析引用。</p>
                  )}
                </section>
              </div>
            </div>
          )}
          {page === "diff" && (
            <div className="code-layout">
              <section className="panel file-panel">
                <div className="panel-header">
                  <h2>变更文件</h2>
                  <span className="badge">{changes.length}</span>
                </div>
                <Button
                  className="wide"
                  onClick={() => baselineInput.current?.click()}
                >
                  <Upload size={16} /> 导入历史快照
                </Button>
                {workspace.baseline ? (
                  changes.map((c) => (
                    <button
                      className={`file-row ${activeFile === c.path ? "active" : ""}`}
                      key={c.path}
                      onClick={() => choose(c.path, "diff")}
                    >
                      <GitCompare size={16} />
                      {c.path}
                      <small>{c.status}</small>
                    </button>
                  ))
                ) : (
                  <p className="empty">请导入相同项目的历史目录以生成 Diff。</p>
                )}
                {workspace.baseline && !changes.length && (
                  <p className="empty">未检测到文件变更。</p>
                )}
              </section>
              <section className="panel editor-panel">
                <div className="panel-header">
                  <h2>
                    {changes.some((c) => c.path === activeFile)
                      ? activeFile
                      : (changes[0]?.path ?? "变更审查")}
                  </h2>
                  <span className="badge">基线 → 当前</span>
                </div>
                {workspace.baseline && changes.length ? (
                  (() => {
                    const path = changes.some((c) => c.path === activeFile)
                      ? activeFile
                      : changes[0].path;
                    return (
                      <DiffEditor
                        key={path}
                        height="620px"
                        language="typescript"
                        original={workspace.baseline?.[path] ?? ""}
                        modified={workspace.files[path] ?? ""}
                        options={{
                          readOnly: true,
                          originalEditable: false,
                          minimap: { enabled: false },
                          renderSideBySide: true,
                        }}
                      />
                    );
                  })()
                ) : (
                  <div className="empty-state">
                    <GitCompare size={38} />
                    <h2>暂无可比较变更</h2>
                    <p>导入项目历史快照后即可使用 Monaco Diff Editor。</p>
                  </div>
                )}
              </section>
            </div>
          )}
          {page === "tests" && (
            <>
              <Button onClick={()=>coverageInput.current?.click()}>Import coverage-summary.json</Button>{qualityPanel}
              <div className="callout">
                <CircleAlert size={20} />
                <div>
                  <strong>测试报告导入</strong>
                  <p>
                    此页面读取 Vitest JSON
                    结果。浏览器不执行导入项目的代码。内置示例可在本地运行{" "}
                    <code>npm run test:example</code>，然后导入
                    example/vitest-report.json。
                  </p>
                </div>
                <Button
                  className="primary"
                  onClick={() => reportInput.current?.click()}
                >
                  <Upload size={16} /> 导入 Vitest JSON
                </Button>
              </div>
              <div className="metrics">
                {[
                  ["总用例", counts.total],
                  ["通过", counts.passed],
                  ["失败", counts.failed],
                  ["其他", counts.other],
                ].map(([label, value]) => (
                  <div className="metric" key={label}>
                    <div className="metric-top">{label}</div>
                    <strong>{workspace.report ? value : "—"}</strong>
                    <small>报告断言统计</small>
                  </div>
                ))}
              </div>
              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h2>测试用例</h2>
                    <p>{workspace.report?.source ?? "尚未提供真实报告"}</p>
                  </div>
                  <select
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option value="all">全部状态</option>
                    <option value="passed">通过</option>
                    <option value="failed">失败</option>
                    <option value="skipped">跳过</option>
                    <option value="pending">待定</option>
                  </select>
                </div>
                {workspace.report?.suiteFailures?.map((suite, i) => (
                  <div className="callout" key={i}>
                    <CircleAlert size={18} />
                    <div>
                      <strong>{suite.file} · 套件失败</strong>
                      <pre>{suite.message}</pre>
                    </div>
                  </div>
                ))}
                {reportRows.length ? (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>用例</th>
                          <th>状态</th>
                          <th>耗时</th>
                          <th>失败原因</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportRows.map((c) => (
                          <tr key={c.id}>
                            <td>
                              <strong>{c.name}</strong>
                              <small>{c.file}</small>
                            </td>
                            <td>
                              <span className={`badge status-${c.status}`}>
                                {c.status}
                              </span>
                            </td>
                            <td>
                              {c.duration === null
                                ? "—"
                                : `${c.duration.toFixed(2)} ms`}
                            </td>
                            <td>
                              {c.errors.length ? (
                                <details>
                                  <summary>查看错误</summary>
                                  <pre>{c.errors.join("\n")}</pre>
                                </details>
                              ) : (
                                "—"
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="empty-state">
                    <ListChecks size={38} />
                    <p>暂无符合条件的测试用例</p>
                  </div>
                )}
              </section>
            </>
          )}
          {page === "requirements" && (
            <>
              <section className="panel padded">
                <h2>新增需求</h2>
                <div className="form-row">
                  <input
                    value={reqTitle}
                    onChange={(e) => setReqTitle(e.target.value)}
                    placeholder="输入需求标题"
                  />
                  <Button
                    className="primary"
                    disabled={!reqTitle.trim()}
                    onClick={() => {
                      update({
                        requirements: [
                          ...workspace.requirements,
                          {
                            id: `REQ-${Date.now()}`,
                            title: reqTitle.trim(),
                            files: [],
                            tests: [],
                          },
                        ],
                      });
                      setReqTitle("");
                    }}
                  >
                    <Plus size={16} /> 添加需求
                  </Button>
                </div>
              </section>
              {workspace.requirements.map((r) => (
                <section className="panel padded requirement" key={r.id}>
                  <div className="panel-header no-padding">
                    <div>
                      <span className="badge">{r.id}</span>
                      <h2>{r.title}</h2>
                    </div>
                    <Button
                      onClick={() =>
                        update({
                          requirements: workspace.requirements.filter(
                            (x) => x.id !== r.id,
                          ),
                        })
                      }
                    >
                      删除
                    </Button>
                  </div>
                  <div className="trace-columns">
                    <div>
                      <h3>关联代码文件</h3>
                      {Array.from(new Set([...model.paths, ...r.files])).map(
                        (path) => (
                          <label key={path}>
                            <input
                              type="checkbox"
                              checked={r.files.includes(path)}
                              onChange={() =>
                                update({
                                  requirements: workspace.requirements.map(
                                    (x) =>
                                      x.id === r.id
                                        ? {
                                            ...x,
                                            files: x.files.includes(path)
                                              ? x.files.filter(
                                                  (v) => v !== path,
                                                )
                                              : [...x.files, path],
                                          }
                                        : x,
                                  ),
                                })
                              }
                            />
                            {path}
                          </label>
                        ),
                      )}
                    </div>
                    <div>
                      <h3>关联测试用例</h3>
                      {Array.from(
                        new Set([
                          ...(workspace.report?.cases.map((c) => c.id) ?? []),
                          ...r.tests,
                        ]),
                      ).map((id) => (
                        <label key={id}>
                          <input
                            type="checkbox"
                            checked={r.tests.includes(id)}
                            onChange={() =>
                              update({
                                requirements: workspace.requirements.map((x) =>
                                  x.id === r.id
                                    ? {
                                        ...x,
                                        tests: x.tests.includes(id)
                                          ? x.tests.filter((v) => v !== id)
                                          : [...x.tests, id],
                                      }
                                    : x,
                                ),
                              })
                            }
                          />
                          {workspace.report?.cases.find((c) => c.id === id)
                            ?.name ?? id}
                        </label>
                      ))}
                      {!workspace.report && <p>请先导入测试报告。</p>}
                    </div>
                  </div>
                </section>
              ))}
            </>
          )}
          {page === "logs" && (
            <>
              <section className="panel padded">
                <div className="panel-header no-padding">
                  <h2>开发活动</h2>
                  <Button onClick={() => logInput.current?.click()}>
                    <Upload size={16} /> 导入日志 JSON
                  </Button>
                </div>
                <textarea
                  value={logText}
                  onChange={(e) => setLogText(e.target.value)}
                  placeholder="记录提示词、AI 建议、人工修改或验证过程..."
                />
                <Button
                  className="primary"
                  disabled={!logText.trim()}
                  onClick={() => {
                    update({
                      logs: [
                        ...workspace.logs,
                        {
                          time: new Date().toISOString(),
                          text: logText.trim(),
                        },
                      ],
                    });
                    setLogText("");
                  }}
                >
                  保存记录
                </Button>
              </section>
              <section className="panel padded">
                <h2>活动时间线</h2>
                {workspace.logs.length ? (
                  workspace.logs.map((log, i) => (
                    <div className="timeline" key={i}>
                      <span className="timeline-dot" />
                      <div>
                        <small>{log.time}</small>
                        <p>{log.text}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="empty-state">
                    <Terminal size={34} />
                    <p>暂无开发日志。可添加记录或导入真实案例。</p>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
        <footer>
          DevScope · 本地文件分析 / 报告驱动验证{" "}
          <span>Coverage {pct(workspace.coverage?.total.statements.pct)} / {pct(workspace.coverage?.total.branches.pct)}</span>
        </footer>
      </main>
      <input
        hidden
        aria-label="导入项目目录"
        ref={currentInput}
        type="file"
        {...fileInputProps}
        onChange={(e) => importFolder(e)}
      />
      <input
        hidden
        aria-label="导入基线目录"
        ref={baselineInput}
        type="file"
        {...fileInputProps}
        onChange={(e) => importFolder(e, true)}
      />
      <input
        hidden
        aria-label="导入测试报告文件"
        ref={reportInput}
        type="file"
        accept=".json"
        onChange={(e) => importJSON(e, "report")}
      />
      <input
        hidden
        aria-label="导入案例文件"
        ref={caseInput}
        type="file"
        accept=".json"
        onChange={(e) => importJSON(e, "case")}
      />
      <input hidden ref={coverageInput} type="file" accept=".json" onChange={e=>importJSON(e,"coverage")}/>
      <input
        hidden
        aria-label="导入日志文件"
        ref={logInput}
        type="file"
        accept=".json"
        onChange={(e) => importJSON(e, "logs")}
      />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

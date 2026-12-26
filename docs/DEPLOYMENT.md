# 部署指南

## 本地运行
安装 Node.js 22+，执行 `npm ci`，然后 `npm run test:example` 和 `npm run dev`。

## 静态部署
执行 `npm run build`，将 `dist/` 整体上传至任意静态站点（GitHub Pages、Netlify、Cloudflare Pages 或内部静态服务器）。使用 `npm run preview` 在本地验证生产构建。Vite 使用相对 base，页面内部切换由 React 状态处理，不需要 SPA 路由重写。无需数据库、后端或者 API Key。

## 安全与数据
工作区只在浏览器处理和持久化，使用者自行管理导入数据和导出的报告。发布时请仅包含可信示例，勿打包实际私有代码。静态部署无需上传任意测试执行服务。若未来增加服务端执行，必须采用资源限额和独立隔离环境。

# Agent 维护 Wiki

本文件面向接手本仓库的 AI 协作者（Codex、Claude、dsh 等）：先读这一页拿到项目地图、硬边界、验证门禁与已知坑，再按链接深入。人类向的完整文档索引在 [README.md](README.md)；Qoder 的 Repo Wiki 知识卡以本文件作为一致性校准来源。

## 项目一句话

React + TypeScript + Vite 的 16 款桌游客户端：桌面端用 Tauri 2，iOS 有原生壳；权威房间服务是 Node 进程（[src/server/main.ts](../src/server/main.ts)），同时服务桌面托管、局域网调试与 Linux 服务器版。离线与在线共用同一规则引擎。

## 目录地图

| 目录 | 职责 |
| --- | --- |
| [src/domain](../src/domain) | 游戏规则、房间引擎、协议、回放、AI 策略；游戏清单权威是 [catalogue.ts](../src/domain/catalogue.ts) |
| [src/client](../src/client) | 大厅、牌桌、设置、样式与移动端外壳；自带 3D 场景 |
| [src/server](../src/server) | 无界面权威房间服务：HTTP 静态资源、WebSocket 同步、SQLite 存档 |
| [src-tauri](../src-tauri) | 桌面壳：窗口、托盘、自动更新、公网隧道托管 |
| [ios-native](../ios-native) | iOS 原生壳与页面 |
| [upstream](../upstream) | 原站资源复用与提取脚本；[src/upstream](../src/upstream) 是其构建产物层 |
| [tests](../tests) / [scripts](../scripts) | 测试与质量、验证、构建脚本 |

## 硬边界

1. **依赖方向**（由 [architecture-check.mjs](../scripts/architecture-check.mjs) 强制）：
   - `src/domain` 不得 import `src/client`、`src/server`；
   - `src/server` 不得 import `src/client`；
   - `src/client` 不得 import `src/server`。
2. **上游产物只读**：`upstream/raw/*.js` 经 [build-upstream.mjs](../scripts/build-upstream.mjs) 生成 `src/upstream/factories.js`（约 2 万行），属构建产物。不要手改；改动流程是 `npm run upstream:build`。自有逻辑写在 `src/client` 覆盖层（入口 [OriginalGame.tsx](../src/client/OriginalGame.tsx)）。
3. **伴生桥必须透传 props**：[runtime.ts](../src/upstream/runtime.ts) 的 `bridge` 允许用自有 React 组件替换上游英雄卡、卡牌等组件；替换组件必须把上游传入的 `onClick`、`className`、`style` 等原样转发到根节点。[HeroSurface.tsx](../src/client/HeroSurface.tsx) 曾因只解构 `id/children` 导致三国杀选将整体点不动——改动桥接组件后必须在真实页面验证交互，而不只是确认渲染。
4. **样式叠加顺序**：[main.tsx](../src/main.tsx) 的 CSS 导入顺序即优先级，`table-skins.css` 最后导入。牌桌覆盖优先查 [table-skins.css](../src/client/ui/table-skins.css) 与相邻的 `mobile-*.css`；不要另起一套覆盖文件打破顺序。样式约定见 [样式系统计划](style-system-plan.md) 与 [设计禁止清单](design-prohibitions.md)。
5. **文档门禁**：`docs/*.md` 必须登记到 [docs 索引](README.md) 且相对链接可达，`npm run doc:check` 会拦截死链与漏索引。

## 常用流程

### 开发与预览

```sh
npm run dev            # http://127.0.0.1:1420
npm run dev:lan        # 0.0.0.0，供手机同网访问
npm run server         # 构建并启动房间服务，默认 8787
```

- `?dev=phone`（仅 DEV）：手机壳预览器 [PhoneRoom.tsx](../src/client/dev/PhoneRoom.tsx)，iframe 390×844 / 844×390 可切换。
- `?device-preview=phone`：[phone-preview.ts](../src/client/phone-preview.ts) 强制手机外壳，真实手机与嵌入 iframe 都用它。
- 移动外壳判定：`capabilities.mobileUi || (pointer: coarse) || device-preview`，见 [use-mobile.ts](../src/client/use-mobile.ts)。

### 联机与服务器

- 邀请链接形如 `http://<host>:8787/?room=<id>`；网页手机端用 `?room=&service=` 加入。
- 房间身份与偏好存在 localStorage：`onlinebg.last-room`、`onlinebg.preferences`、`player-name`。
- 服务器版部署（口令门禁、HTTPS、备份）见 [server-edition.md](server-edition.md)、[network.md](network.md)；Docker 入口见根目录 `Dockerfile`。

### 验证门禁

```sh
npm run quality        # tsc + oxlint + 架构检查 + style:lint/audit + doc:check
npm test               # vitest 全量
npm run verify:smoke   # 冒烟；其余 verify:* 按改动面选择
npm run audit:ui       # 界面截图审查
```

改动范围的取舍与实机待验清单见 [verification.md](verification.md)。

### 界面评审

界面与样式改动遵循 [界面评审流程](ui-review-workflow.md) 和 [设计禁止清单](design-prohibitions.md)；样式按设计版本保存与回退，禁止用 `git reset` / `git checkout` 整文件回退代替。

## 已知坑

1. **桥接组件丢 props**：见硬边界第 3 条。判定方法：点选/提交类交互失效但渲染正常时，先查替换组件是否透传事件与 className。
2. **同一浏览器多标签共享身份**：localStorage 按 origin 共享，`?dev=phone` 预览器会以同一玩家身份自动恢复房间；两个标签同时连同一房间会互相干扰，联调时只保留一个活动标签。
3. **移动端横竖屏需要重新载入**：视口变化不一定触发 `--mobile-height` 等键盘启发式变量更新，旋转后 reload 再看布局。
4. **上游文件是 Unicode 转义文本**：`src/upstream/factories.js` 里的中文是 `\uXXXX` 形式，直接 grep 中文关键词找不到；应搜转义序列或先定位再读片段。
5. **假交互 ≠ 真交互**：无头浏览器合成点击只能验证 DOM 事件绑定；选将、出牌这类经过伴生桥的交互，最终以真实点击（Playwright 可信事件或人工）为准。

## 交接规则

- 保留工作树中所有未提交改动，不清理、不覆盖、不回退；提交与推送需要明确指令。
- 新经验先更新本文件或对应 `docs/` 文档，再改代码；本文件与生成的知识卡冲突时以本文件为准。

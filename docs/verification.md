# 验证入口

日常按改动范围选择测试；发布前执行完整验证。

| 范围                                           | 入口                                                                                                                                                                                                                                                  |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 客户端语音、房间授权与 HTTP／SDK               | [验证索引与人工通话步骤](client-voice.md#实现与验证索引)                                                                                                                                                                                              |
| 动画目标跟随布局与清理                         | [布局跟随测试](../tests/table-anchors.test.ts)、[采样测试](../tests/table-animation-sampling.test.ts)                                                                                                                                                 |
| 卡坦岛原牌桌与规则联动                         | [多席位渲染测试](../tests/catan-renderer.test.tsx)、[版本同步与触屏手势](../scripts/browser-controls.mjs)                                                                                                                                             |
| 游戏语义与 UNO 3D 翻牌                         | [语义测试](../tests/game-motion-events.test.ts)、[八游戏浏览器检查](../scripts/verify-experience.mjs)、[UNO 双视角检查](../scripts/verify-uno-motion.mjs)、[原生翻牌检查](../scripts/native-motion-smoke.js)（`COMPANION_SMOKE_PROFILE=motion`）      |
| 四川麻将规则、隐藏牌、并行 AI 与确定性回放     | [规则测试](../tests/sichuan-mahjong.test.ts)、[AI 测试](../tests/sichuan-ai.test.ts)                                                                                                                                                                  |
| 四川麻将真实服务三端＋AI、手机布局、结算和回放 | [浏览器验证](../scripts/verify-sichuan.mjs)、[审核入口](review-and-submit.md#本地-macos-审核应用)                                                                                                                                                    |
| 四川麻将原生本地线程与真人操作                 | [原生验证](../scripts/native-mahjong-smoke.js)（`COMPANION_SMOKE_PROFILE=mahjong`）                                                                                                                                                                   |
| 社交模型、消息序号与资源                       | [互动与消息](../tests/social.test.ts)、[阅读状态](../tests/chat-read.test.ts)、[旧存档升级](../tests/archive-upgrade.test.ts)                                                                                                                         |
| AI 聊天、公开上下文与 Provider 回退            | [房间/协议测试](../tests/companion.test.ts)、[LLM Runner 测试](../tests/llm-runner.test.ts)、[社交反应测试](../tests/table-mind-social.test.ts)、[聊天补全](../tests/chat-suggestions.test.ts)、[键盘填充](../tests/chat-composer.test.tsx)、[AI 标记](../tests/companion-ui.test.tsx)、[Provider 适配器](../tests/ai-providers.test.ts)、[本机配置](../tests/ai-config.test.ts)、[AI 连接测试](../scripts/verify-companion.mjs)、[LLM 席位](../tests/llm-seat.test.ts)、[TableMind 编排](../tests/table-mind.test.ts)、[房间事件](../tests/table-events.test.ts)、[UNO 局面](../tests/uno-perspective.test.ts)、[牌桌记忆](../tests/table-memory.test.ts)、[LLM 席位烟测](../scripts/verify-llm-seat.mjs)、[真实服务烟测](../scripts/verify-companion.mjs)、[事件反应烟测](../scripts/verify-table-reactions.mjs)、[本机 Provider 烟测](../scripts/verify-companion.mjs) |
| 服务身份与手机延迟链路                         | [权限和投影复用](../tests/service-host.test.ts)、[增量基线](../tests/snapshot-sync.test.ts)、[真实延迟代理与手机浏览器](../scripts/verify-mobile-host.mjs)                                                                                            |
| 卡坦岛地图、交易、发展卡、强盗与回放           | [规则测试](../tests/catan.test.ts)、[事务与回放](../tests/catan-transactions.test.ts)、[三个真实浏览器牌桌](../scripts/verify-catan.mjs)                                                                                                              |
| 常用语与扩展特效契约                           | [偏好和互动目录](../tests/social-preferences.test.ts)                                                                                                                                                                                                 |
| 毒药完整对局与手牌隔离                         | [毒药测试](../tests/poison.test.ts)                                                                                                                                                                                                                   |
| 3D 渲染选择、台球后处理与上下文丢失 | [场景测试](../tests/scene3d.test.ts)、[台球场景测试](../tests/pool-3d.test.tsx) |
| 你画我猜房主词库与可见性 | [词库测试](../tests/drawguess-words.test.ts) |
| 法语模式长局回放、观战房主与画板同步 | [房间测试](../tests/fayu-canvas-sync.test.ts)、[画板编辑测试](../tests/canvas-edits.test.ts)、[坏档隔离测试](../tests/storage.test.ts) |
| 黄金矿脉实时钩子、共享路线、AI 与联机                   | [规则测试](../tests/miner.test.ts)、[UI 测试](../tests/miner-ui.test.tsx)、[双人烟测](../scripts/verify-miner.mjs)、[AI 烟测](../scripts/verify-miner.mjs)                                                                                            |
| 并行、取消与审核记录控制                       | [真实线程测试](../tests/compute.test.ts)、[记录开关](../tests/audit-recording.test.ts)、[性能基准](../scripts/benchmark-ai.mjs)                                                                                                                       |
| 八游戏回放只读与头像契约                       | [牌桌测试](../tests/game-surface.test.tsx)                                                                                                                                                                                                            |
| 缓存清理与存档保护                             | [真实浏览器存储](../scripts/verify-cache.mjs)、[原生缓存测试](../src-tauri/src/cache.rs)                                                                                                                                                              |
| 武将解释与原牌桌                               | [资料覆盖](../tests/hero-guide.test.ts)、[武将渲染](../tests/sgs-renderer.test.tsx)                                                                                                                                                                   |
| 手机与三个客户端社交流程                       | [打包服务回归](../scripts/verify-social.mjs)                                                                                                                                                                                                          |
| Windows 后台进程无控制台                       | [进程测试](../src-tauri/src/hosting.rs)、[Windows 工作流](../.github/workflows/desktop.yml)                                                                                                                                                           |
| 游戏原资源与渲染                               | [upstream.test.ts](../tests/upstream.test.ts)、[checkers-renderer.test.tsx](../tests/checkers-renderer.test.tsx)                                                                                                                                      |
| 规则与观察隔离                                 | [engine.test.ts](../tests/engine.test.ts)、[ddz.test.ts](../tests/ddz.test.ts)、[checkers.test.ts](../tests/checkers.test.ts)、[expansion.test.ts](../tests/expansion.test.ts)                                                                        |
| 策略、完整 AI 对局与审核                       | [ai.test.ts](../tests/ai.test.ts)、[strategy-search.test.ts](../tests/strategy-search.test.ts)、[strategies.test.ts](../tests/strategies.test.ts)                                                                                                     |
| 生命周期、游戏切换、席位、恢复和动作去重       | [room.test.ts](../tests/room.test.ts)、[room-lifecycle.test.ts](../tests/room-lifecycle.test.ts)、[游戏切换](../tests/room-game-switch.test.ts)、[connection.test.ts](../tests/connection.test.ts)                                                    |
| 真实 SQLite、确定性回放                        | [storage.test.ts](../tests/storage.test.ts)、[replay.test.ts](../tests/replay.test.ts)                                                                                                                                                                |
| 桌面菜单与审核偏好                             | [菜单测试](../tests/desktop-context-menu.test.ts)、[偏好测试](../tests/themes.test.ts)、[跳棋渲染](../tests/checkers-renderer.test.tsx)                                                                                                               |
| 命令作用域与主题契约                           | [commands.test.ts](../tests/commands.test.ts)、[themes.test.ts](../tests/themes.test.ts)                                                                                                                                                              |
| 样式 token、级联层级、断点与开发陈列页         | [style-system.test.tsx](../tests/style-system.test.tsx)、[样式违规基线门禁](../scripts/style-lint-gate.mjs)、[基线](../scripts/style-lint.baseline.json)、[样式审计](../scripts/style-audit.mjs)、[Stylelint](../stylelint.config.mjs) |
| 台球物理、规则、AI、房间与回放                 | [pool-physics.test.ts](../tests/pool-physics.test.ts)、[pool-rules.test.ts](../tests/pool-rules.test.ts)、[pool-ai.test.ts](../tests/pool-ai.test.ts)、[pool-room.test.ts](../tests/pool-room.test.ts)、[pool-ui.test.tsx](../tests/pool-ui.test.tsx) |
| 代码质量、导入边界与快速 CI                    | [代码质量工作流](../.github/workflows/quality.yml)、[架构检查](../scripts/architecture-check.mjs)、[文档完整性](../scripts/doc-check.mjs)、[Oxlint 配置](../.oxlintrc.json) |
| 主链路开房、手机加入、UNO 推进与刷新恢复        | [烟测脚本](../scripts/verify-main-path.mjs)、[工作流](../.github/workflows/main-path.yml)；同时检查文档与哈希资源的缓存头 |
| 服务进程重启、身份与聊天恢复                   | [verify-restart.mjs](../scripts/verify-restart.mjs)                                                                                                                                                                                                   |
| 隔离服务、聊天主动开启与三个真实浏览器客户端   | [verify-client.mjs](../scripts/verify-client.mjs)、[smoke-client.mjs](../scripts/smoke-client.mjs)                                                                                                                                                    |
| 四游戏 WebSocket 联机                          | [smoke-network.mjs](../scripts/smoke-network.mjs)                                                                                                                                                                                                     |
| 原生 WebView、控件和离线 Worker                | [原生入口](../src-tauri/examples/smoke.rs)、[交互脚本](../scripts/native-smoke.js)                                                                                                                                                                    |
| 原生公网生命周期与浏览器好友入口               | [房主入口](../src-tauri/examples/hosting_smoke.rs)、[房主脚本](../scripts/native-hosting-smoke.js)、[好友脚本](../scripts/smoke-host-guest.mjs)                                                                                                       |
| 平台自动构建与单平台选择                       | [工作流](../.github/workflows/desktop.yml)、[平台选择](../scripts/ci-platforms.mjs)、[选择测试](../tests/ci-platforms.test.ts)                                                                                                                        |
| Windows 正式应用与测试程序的系统控件清单       | [构建入口](../src-tauri/build.rs)、[共用清单](../src-tauri/windows-app-manifest.xml)                                                                                                                                                                  |
| 原生测试启动与进程输出                         | [启动入口](../scripts/native-smoke-runner.mjs)、[真实子进程测试](../tests/native-smoke-runner.test.ts)                                                                                                                                                |

`npm run verify:smoke` 与 GitHub Actions 共用 [完整浏览器检查清单](../scripts/verify-smoke.mjs)，执行所有检查并输出 `.tmp/smoke/results.json`；任一失败均返回非零状态。`npm run verify:client` 自动启动独立服务与存档目录。浏览器支持 CHROME_PATH，未指定时选本机 Chrome 或 Playwright Chromium。网络脚本通过 TEST_SERVICE 指定入口、TEST_GAME 指定游戏。原生脚本通过 COMPANION_SMOKE_OUTPUT 指定结果文件，运行 `cargo run --release --example smoke --features tauri/custom-protocol`。

## 当前验证

2026-10-04 至 2026-10-06：按本轮改动范围执行测试，验证入口均使用实际规则、工作线程、存储和隔离服务。

- 规则与领域：毒药完整真人／AI 对局、隐藏信息、药锅收牌；卡坦岛 2／3／5／8 人地图与初始建造、银行和真人交易、发展卡、强盗、特殊建造与确定性回放；原游戏回放只读；切换与席位调整的原子性；房间生命周期、消息与真实 SQLite 回放恢复。
- 计算：真实 Node 工作线程与单线程动作及审核一致；过期任务取消后可继续计算；审核默认关闭、显式启用与停用后的存储行为。
- 浏览器：关于页双链接、游戏大厅、主题与控件、键盘动作、本地恢复、回放播放／暂停／倍速；聊天未读、历史阅读、通知、可编辑常用语、消息时间、侧栏宽度保存、20 种特效的三端同步、点击穿透与动画清理、手机核心界面、武将详情和联机切换。
- 卡坦岛浏览器牌桌：三人及八人真人客户端（含手机布局）直接点击 SVG 完成蛇形建造、掷骰快捷键、同步显示与只读回放；本地轮流切换席位完成建造。
- macOS 原生 WebView：右键菜单抑制、默认审核隐藏、武将详情、统一深色控件、离线 Worker、确认、回放、重开与关闭；卡坦岛本地三人蛇形建造与原骰子按钮。
- 临时公网：macOS 原生房主与移动浏览器经 HTTPS／WSS 邀请、对局、聊天、身份恢复；同房切换保持公网入口，结束／退出的取消和确认、活动服务缓存保护及进程关闭。
- 缓存：真实 IndexedDB 大小与清理、活动对局和身份保留；原生目录清理保留房间数据库。
- 手机服务模式：电脑不占席位，两个手机布局客户端控制开局、同房切换与卡坦岛建造；服务管理窗口断开不暂停牌桌。人工增加 360 ms 往返延迟时，提示即时可见、重复点击只提交一次；聊天不再深拷贝牌桌，手机不自动覆盖服务计算配置。
- 服务重启：实际 SQLite、原身份与暂停恢复、确定性回放重建、动作去重。
- AI 聊天：共享内核 v0.1.0 的 52 个用例通过；游戏侧房间/协议、黄金矿脉规则/契约/AI/手机能力、双人烟测与单人 AI 烟测、@/指令补全与键盘填充、五种 Provider 适配器、本机 AI 配置、LLM 席位候选选择与解析、TableMind 编排、导演社交反应、LLM Runner、房间事件、UNO 局面投影与牌桌记忆测试通过；`npm run verify:companion` 使用真实房间服务、WebSocket 与 fake provider 跑通创建房间、AI 配置命令、聊天、AI 回复、AI 席位名称与快照配置状态；`npm run verify:table-reactions` 用真实房间服务 + fake provider 验证动作事件触发桌搭子反应；`npm run verify:llm-seat` 用真实房间服务 + fake provider 验证 LLM 席位选择合法候选并推进对局；`npm run verify:companion:local` 用本机假 OpenAI 服务验证设置内 `ai-config`、`ai-test` 连接测试与 OpenAI Provider 适配；`npm run verify:companion:real` 在设置 `COMPANION_LLM_*` 后通过 `ai-config` 验证真实模型链路。真实模型语气、频率、延迟与界面开关、AI 标记、停用行为由用户手动验收。

手机网络优化测量见 [浏览器与延迟代理数据](benchmarks/mobile-network.json)：对同一组更新比较实际增量包与完整包，另测操作反馈时间；这是手机布局模拟，不是物理手机或公网实测。

性能测量使用 [基准脚本](../scripts/benchmark-ai.mjs)，实测数据见 [CPU 基准](benchmarks/ai-cpu.json)，固定局面与搜索预算；结果随硬件和同时运行的任务变化。当前使用 CPU 搜索，尚未接入 GPU 推理后端。

macOS ARM64 构建使用同一次准备流程生成前端和内置服务；配置见 [桌面构建](../src-tauri/tauri.conf.json)。GitHub 自动构建与 Windows 控制台检查入口见 [工作流](../.github/workflows/desktop.yml)。

## 实机待验

Windows 11 上两个服务进程的窗口行为、系统通知、高 DPI（125%／150%／200%）、中文输入法；iOS Safari／Android Chrome 的软键盘、触屏完整对局、锁屏与 Wi-Fi／移动数据切换；至少三台独立设备及不同网络联机。浏览器模拟和 Windows Server 构建机不替代这些实机检查。

斗地主规则、组合候选与公开信息 AI 入口见 [斗地主](ddz.md)。其他游戏的规则、完整 AI 对局与策略审核入口由测试索引定义；语音见 [房间语音](client-voice.md)。

## 游戏与发布验证入口

| 覆盖                                                                                     | 入口                                                                                                                        |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 图标、卡坦岛背景边界、璀璨宝石规则与投影                                                 | [game-expansion.test.ts](../tests/game-expansion.test.ts)                                                                   |
| 两款 AI 完整对局、公开报价约束与种子重现                                                 | [economic-ai.test.ts](../tests/economic-ai.test.ts)                                                                         |
| 真实 Worker、预算、取消与审核样本重现                                                    | [compute.test.ts](../tests/compute.test.ts)                                                                                 |
| 浏览器房间菜单、桌面点击与触屏建造                                                       | [交互入口](../scripts/browser-controls.mjs)                                                                                 |
| 双平台文件、版本标签与 SHA-256                                                           | [release-assets.test.ts](../tests/release-assets.test.ts)                                                                   |
| 璀璨宝石真实桌面／手机点击、联机、回放与本地 AI                                          | [verify-splendor.mjs](../scripts/verify-splendor.mjs)                                                                       |
| 宝石选中与禁用时颜色、引导开启时真实出牌                                                 | [verify-splendor.mjs](../scripts/verify-splendor.mjs)                                                                       |
| 五游戏引导、默认关闭、步骤导航、个人偏好与手机布局                                       | [契约测试](../tests/beginner-guide.test.ts)、[浏览器检查](../scripts/verify-beginner-guides.mjs)                            |
| 原规则锦囊身份与全部十五种说明                                                           | [锦囊内容测试](../tests/trick-guide.test.ts)                                                                                |
| 弹窗坐标、嵌套菜单 Escape 隔离、真实三国杀存档、锦囊悬停／键盘／触屏、牌桌定位与标记清理 | [交互检查](../scripts/verify-education.mjs)                                                                                 |
| 八款牌桌的低高度窗口、横竖屏、引导与聊天切换、沉浸模式进入及聊天内恢复                   | [视口检查](../scripts/verify-viewport.mjs)                                                                                  |
| 卡坦岛真实联机、缩放后 SVG 点击、热座与回放                                              | [verify-catan.mjs](../scripts/verify-catan.mjs)                                                                             |
| 六个困难跳棋 AI、真实计算统计、暂停恢复、缩小地图与尺寸保存                              | [契约测试](../tests/ai-observation.test.ts)、[浏览器检查](../scripts/verify-ai-observation.mjs)                             |
| 原生牌桌与 AI                                                                            | [原生脚本](../scripts/native-smoke.js)                                                                                      |
| 默认隐藏测试与设置保存                                                                   | [偏好测试](../tests/benchmark-preferences.test.ts)                                                                          |
| 平级线程、故障诊断、重试与释放                                                           | [真实端口和线程](../tests/browser-compute.test.ts)、[浏览器故障注入](../scripts/verify-flat-workers.mjs)                    |
| 完整牌桌、头像、辅助分栏与主动打开                                                       | [浏览器交互](../scripts/verify-workspace.mjs)                                                                               |
| 原生六困难 AI、暂停恢复                                                                  | [AI 原生脚本](../scripts/native-ai-smoke.js)、[原生入口](../src-tauri/examples/smoke.rs)；设置 `COMPANION_SMOKE_PROFILE=ai` |
| 经济游戏 CPU 实测                                                                        | [记录](benchmarks/economic-ai.json)、[入口](../scripts/benchmark-ai.mjs)                                                    |

本机已验证的完整自我对局人数与结果由经济游戏测试输出，真人牌桌使用真实 Chromium 与 macOS WebView 验证；手机浏览器为触屏尺寸模拟。困难搜索按时间预算比较实际完成样本量，未评测胜率提升，不代表 AMD Ryzen 9 9955HX／RTX5080 的实机性能。Windows 11 安装需实机验收；自动构建与 Release 产物由 GitHub 工作流提供。

本轮平级线程已在 Chromium 和 macOS 打包 WebView 完成六困难 AI 的 30 次决策及暂停恢复；macOS 原生普通跳棋已验证真人出牌、AI 计算与暂停恢复。浏览器已验证加载失败诊断、显式重试和结束后的线程释放。Windows 原生 AI 由用户手动验收；原生辅助窗口采用异步创建以避免 WebView2 同步创建死锁，平台验收以工作流及实机结果为准。完整牌桌与回放入口见 [桌面牌桌](workspace-and-windows-ai-plan.md)。

## 桌面牌桌审核入口

| 覆盖                                                     | 入口                                                                                                                                                                                                        |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 原生窗口身份、设置请求与游戏配置校验                     | [native-windows.test.ts](../tests/native-windows.test.ts)、[Rust 窗口测试](../src-tauri/src/windows.rs)                                                                                                     |
| 辅助区域尺寸与原生请求契约                               | [table-layout.test.ts](../tests/table-layout.test.ts)                                                                                                                                                       |
| 完整牌桌、辅助区域、默认关闭、地图与低高度               | [verify-workspace.mjs](../scripts/verify-workspace.mjs)                                                                                                                                                     |
| 五游戏真实双人局面的具体目标与缺失条件                   | [verify-guide-targets.mjs](../scripts/verify-guide-targets.mjs)、[guide-targets.test.ts](../tests/guide-targets.test.ts)                                                                                    |
| macOS 系统辅助窗口、窗口缩放、回放、主牌桌连续与阶段记录 | [原生入口](../src-tauri/examples/smoke.rs)、[主窗口脚本](../scripts/native-smoke.js)、[辅助窗口脚本](../scripts/native-auxiliary-smoke.js)、[结果与截止时间](../src-tauri/examples/support/smoke_report.rs) |

macOS 原生窗口已验证设置控件尺寸、游戏操作、关于、回放、窗口边缘缩放，以及聊天在边缘区域与原生窗口间切换并保留消息、引导窗口定位主牌桌具体棋格；关闭辅助窗口后主牌桌继续。临时公网回归已验证辅助窗口关闭后 HTTPS 健康检查可达，复用同一公网地址，并显式停止服务。

Chromium 已验证边缘分栏拖动、Escape 取消、默认收起、完整头像和牌桌、原生窗口切换与消息保留；五游戏全部引导步骤、具体元素与缺失目标条件；八游戏低高度桌面及触屏横竖屏；三端社交同步及璀璨宝石真实操作、联机、AI 与回放。独立公网浏览器入口使用 `TEST_SERVICE` 和 `TEST_ROOM` 指定已启动的房间。

Windows 11 原生窗口、DPI、输入法与跳棋 AI 仍需对应平台验收。系统确认弹窗已接入原生插件并通过编译，取消和确认操作仍需人工检查。

手动运行工作流可选择 `all`、`windows` 或 `macos`；提交的独立末尾行 `CI-Platforms: windows` 可仅验证 Windows。版本标签始终验证双平台；单平台检查不会发布缺少另一平台的 Release。

界面／游戏动画四组合、真实动作与头像同步见 [verify-experience](../scripts/verify-experience.mjs)；头像和动效测试入口见 [体验文档](ui-motion-plan.md)。

四川麻将已在真实 Chromium 三席＋服务端 AI 跑完牌局，验证同时换三张和定缺、私牌投影、出牌动画、聊天、托管及取消、零和结算、回放播放暂停与只读；检查 1366×768、390×844、844×390。困难 AI 通过真实 CPU Worker 决策与已完成抽样的审核复现。手机尺寸使用触屏模拟，不能代替真实设备与 Windows WebView2 验收。

四川麻将 macOS WebView 已验证本地 AI 线程、自动换牌与定缺、本人出牌、对手牌背、托管／取消和手牌边界。当前审核应用与打开方式见 [本地审核入口](review-and-submit.md#本地-macos-审核应用)。

多人房间的记录事务、关闭保存、清理后不回填、恢复数据隔离与准备状态由 [记录测试](../tests/record-history.test.ts)、[房间测试](../tests/room-polish.test.ts) 覆盖。界面操作由用户依照 [手动验收](multiplayer-room-experience.md#手动验收) 执行；不启动浏览器或桌面界面自动化检查。

发布检查顺序与缓存配置以 [桌面工作流](../.github/workflows/desktop.yml) 为准；原生编译参数以 [Cargo profile](../src-tauri/Cargo.toml) 为准。Windows 不运行原生 AI smoke；规则单元测试与后台进程检查继续执行。

非游戏更新的牌桌副本复用与真实动作隔离由 [内存渲染测试](../tests/game-render-cache.test.tsx) 验证；该测试不创建浏览器或桌面窗口。

检查脚本的静态源码依赖与目录加载由 [Node 导入检查](../tests/smoke-imports.test.ts) 在独立进程验证，不启动浏览器。

布局变化后的动画副本与尺寸同步、源元素透明度保留由 [动画采样测试](../tests/table-animation-sampling.test.ts) 覆盖；浏览器落点精度入口为 [体验检查](../scripts/verify-experience.mjs)。

手机牌桌、共享主题与链接加入见 [人工验收入口](mobile-table-review.md)；非界面检查见 [手机结构](../tests/mobile-experience.test.tsx)、[邀请解析](../tests/invitation.test.ts)、[缩放几何](../tests/map-view.test.ts)、[主题](../tests/themes.test.ts)、[原生重试](../src-tauri/src/hosting_retry.rs)。

横幅授权、去重与回放注释见 [横幅测试](../tests/banner.test.ts)，本机开关、时钟差与队列见 [显示测试](../tests/banner-display.test.tsx)，图片隔离和回收见 [文件存储](../tests/attachments.test.ts)、[本机图片](../tests/chat-image-storage.test.ts)，HTTP 与连接见 [媒体 HTTP](../tests/media-http.test.ts)、[WebSocket](../tests/connection.test.ts)，等待室与快捷键见 [结构](../tests/mobile-room-toolbar.test.tsx)、[注册](../tests/room-command-registration.test.tsx)，声音资源见 [调度](../tests/cue-player.test.ts)。真实手机与桌面界面验收见 [手动步骤](mobile-social-experience.md#手动验收)。

横屏视口、图片档位与指令目录见 [策略检查](../tests/landscape-social-policy.test.ts)，全部游戏的真实组件静态输出与共享开关契约见 [结构检查](../tests/landscape-game-structure.test.tsx)，地图旋转后相对位置见 [几何检查](../tests/map-view.test.ts)。这些检查不运行浏览器或操作屏幕，实际验收见 [横屏手动清单](mobile-landscape-plan.md#手动验收)。

Graphwar 规则、回放、真实 CPU Worker 与 HTTP/WebSocket 验证见 [测试入口与手动清单](graphwar-plan.md#验证入口)。静态组件检查不启动界面；Windows、手机与跨网络验收由用户手动执行。

Graphwar 的血量、弧长衰减、自适应采样、密集地图通路和战术行为见 [平衡检查与手动审核](graphwar-balance-plan.md#验证与手动审核)。界面、设备性能和真人难度仍由用户手动判断。

Graphwar 选兵、首轮护阵、移动判定、补位幂等及地图初始记录见 [战术测试](../tests/graphwar-tactics.test.ts)。指定士兵间投掷通过 [真实 WebSocket](../tests/graphwar-network.test.ts) 检查；实际轨迹、图层与触控由用户按 [手动清单](graphwar-interaction-plan.md#手动审核) 验收。

CI 房间身份与标题通过 [语义契约](../src/client/room-surface.ts) 和 [共享脚本入口](../scripts/browser-controls.mjs) 读取，不解析展示文案；契约检查见 [静态组件](../tests/mobile-room-toolbar.test.tsx)、[脚本](../tests/smoke-contract.test.ts)。手机拖动以触摸输入检查。界面 smoke 在 GitHub runner 执行，本机仍由用户手动验收。

Dominion 的规则、真实 CPU Worker、房间恢复、回放与静态组件验证见 [验证入口与手动审核](dominion.md#非界面验证)。

Dominion 的隔离浏览器截图与布局尺寸检查入口见 [界面验证](dominion.md#非界面验证)；截图检查须有界面自动化授权，不操作用户桌面。

秘塔远征的首章固定种子实测、真实 Worker、重启后的 HTTP/WebSocket 恢复和手动审核见 [验证入口](expedition.md#非界面验证)。

大厅进入远征/麻将改为侧栏选项，准备页与全游戏开局/重开入口由房间界面统一；麻将手牌在选择阶段的可点击性由[麻将选择测试](../tests/mahjong-selection.test.tsx)覆盖。这些是静态/规则测试，实际视觉与触控仍需用户手动验收。

首领议程、部件、阶段与机制面板投影见[首领机制测试](../tests/expedition-boss-mechanics.test.tsx)。封牌、封口、金币与遗物掠夺、反制遗物、当铺、赌局、禁书库、追猎台、深渊裂隙、56 件遗物及两个新职业见[高级机制测试](../tests/expedition-advanced-mechanics.test.tsx)。职业详情、起始牌组、流派关键词和完整职业牌池也由该测试覆盖。能力较强 AI 的真实 `decide` 分支、低血量路线偏好与未探索环路评估见[困难 AI 测试](../tests/expedition-hard-ai.test.ts)。N0–N10 累积规则、十一种路线、分叉上限、曲线碰撞与不穿节点见[阶位与地图测试](../tests/expedition-ascension-map.test.ts)，复仇、汲取、超载、壁垒与随机词条组合见[敌人特性测试](../tests/expedition-enemy-traits.test.ts)。固定种子 N 阶抽样使用 `EXPEDITION_BENCHMARK_ASCENSIONS=0,5,10 EXPEDITION_BENCHMARK_SEEDS=4 npm run benchmark:expedition-chapter`。实际动画、触控、曲线观感和视觉层级仍由用户手动验收。

节点资源快照、六行支线归位、抢商店封店、AI 招募与三种队友存续规则见[节点系统测试](../tests/expedition-node-systems.test.ts)；遗物获得浮层见[遗物获得测试](../tests/expedition-relic-gained.test.tsx)。自动代理断点、AI 路线风格与探索型裂隙选择见[演练逻辑测试](../tests/expedition-lab.test.ts)，开发态牌桌控制条见[开发控制测试](../tests/expedition-dev-controller.test.tsx)。`npm run build && npm run verify:expedition-dev-scope` 检查正式构建不存在开发控制标记。体验曲线、指标和目标区间见[体验量化方案](expedition-experience-design.md)，独立报告使用 `npm run analyze:expedition-experience` 生成到 `artifacts/expedition-experience/`。

N0–N10 与三档难度扫描使用 `python3 scripts/run_expedition_difficulty.py`。用 `--games` 指定总运行数，或使用 `--seeds` 指定每个组合的运行数；`--seed-mode fixed|random` 切换固定与随机种子，`--workers` 控制 Python 并行线程数。固定种子三局、随机种子两局以及 33 个配置的单种子并行烟雾运行均已验证；完整结果写入 `artifacts/expedition-difficulty-python/` 的 Markdown、JSON 和 SVG。

牌桌快照保留当前席位 `candidates` 的回归测试见[牌桌快照测试](../tests/game-snapshot.test.ts)。开发断点暂停、玩家合法操作覆盖以及房间确认后继续自动前进见[开发控制测试](../tests/expedition-dev-controller.test.tsx)。

遗物获得浮层见[遗物获得测试](../tests/expedition-relic-gained.test.tsx)，队友行装与卡牌服务布局由[呈现测试](../tests/expedition-presentation.test.tsx)和[卡牌服务测试](../tests/expedition-card-service.test.tsx)覆盖。实际视觉、滚动和触控仍需人工检查。

专注模式、变化宽度路线、动效生命周期和语音控件结构的验证入口见 [体验清单](expedition-experience.md)。

偏好默认值与大厅设置入口由 [房间体验测试](../tests/room-experience.test.tsx) 覆盖；语音配置指引入口见 [设置](../src/client/Settings.tsx)，实际操作见 [使用指南](getting-started.md) 和 [语音人工验收](client-voice.md#手动审核)。测试不启动麦克风或打开系统浏览器。

变声算法的实际离线样本、输出路由、组合键录入和横幅颜色见 [使用与验证入口](voice-effects-and-input.md#实现与非界面检查)。

大厅、存档维护、快捷键与平台菜单的实现索引、非界面证据和人工步骤见 [房间体验审核](room-experience.md)。

界面与显示批次：[视觉控件与文本字段摘要](../tests/visual-system.test.tsx)、[界面显示设置](../tests/display-settings.test.tsx)、[动画开关](../tests/motion-controls.test.tsx)、[大厅稳定与横幅/远征样式](../tests/visual-system.test.tsx)。远征抽屉、详情牌面、字体缩放、焦点缺口和大厅抽动仍需用户手动核对。

文字选择范围、原生全选与场景过渡检查见 [审核入口](selection-and-scene-transitions.md)。

开房／开局反馈、窗口就绪、隐藏复用及相关人工步骤见 [操作与窗口审核](action-feedback-and-windows.md)。

正式更新的许可、代理、版本、官方签名与跨版本安装验收见 [软件更新](updating.md)。

多游戏契约与模式定向检查：`.tmp/docs` 视觉样板、[视觉控件与文本字段摘要](../tests/visual-system.test.tsx)、[界面显示设置](../tests/display-settings.test.tsx)、[设置搜索](../tests/settings-search.test.ts)、[大厅模式配置](../tests/game-mode-config.test.tsx)、[完整模式对局](../tests/game-mode-play.test.tsx)、[独立练习场](../tests/practice.test.ts)、[练习场引导布局](../tests/practice-layout.test.tsx)、[飞行棋棋盘、天气层与状态面板](../tests/flight-renderer.test.tsx)、[引导目标精度](../tests/guide-targets.test.ts)、[引导与模式课程](../tests/beginner-guide.test.ts)、[关于与仓库链接](../tests/about.test.tsx)、[成就定义、回放判定与持久化](../tests/achievements.test.ts)、[成就陈列室与连接状态](../tests/achievements-ui.test.tsx)、[成就系统消息](../tests/achievement-chat.test.ts)、[消息系统样式](../tests/chat-system.test.tsx)、[恢复抽屉](../tests/resume-drawer.test.tsx)、[引导说明避让](../tests/guide-caption.test.ts)、[契约测试](../tests/challenges.test.ts)、[UNO 队伍](../tests/uno-team.test.ts)、[飞行棋风暴天气、侧风能量与移动预判](../tests/flight-storm.test.ts)、[跳棋据点攻防](../tests/checkers-siege.test.ts)、[遗物获得浮层](../tests/expedition-relic-gained.test.tsx)、[命令默认绑定](../tests/commands.test.ts)、[更新进度与提醒](../tests/updater-policy.test.ts)、[跨平台字体](../tests/font-system.test.ts)、[Graphwar 风暴与数学函数](../tests/graphwar-rules.test.ts)、[Graphwar MathLive 输入与侧栏记录](../tests/graphwar-ui.test.tsx)、[日本立直东风战与透明麻将](../tests/mahjong-washizu.test.ts)、[模式回放](../tests/mode-replay.test.ts) 与 [素材校验](../tests/art-assets.test.ts)。开发态手机房间（`?dev=phone`）需由用户手动打开并粘贴邀请链接检查；不执行浏览器自动化。

台球规则、物理、AI、2D/3D 和真实双端同步见[台球验收索引](pool-plan.md#验收)。发布范围检查允许台球使用的 Three.js，同时排除城市源码与资产，见[范围测试](../tests/release-scope.test.ts)。

# OnlineBGClient

和朋友一起玩的在线桌游客户端：16 款桌游与原创玩法，房间由房主电脑或你的 Linux 服务器托管，朋友用邀请链接从桌面客户端或手机浏览器加入，AI 补足席位。

支持 macOS / Windows 桌面客户端、iOS 原生壳、手机浏览器牌桌，以及可在 Linux 服务器上常驻的服务器版。

[下载桌面版](https://github.com/XYXBlAcG/OnlineBGClient/releases) · [服务器版](docs/server-edition.md) · [快速上手](docs/getting-started.md) · [文档索引](docs/README.md)

## 游戏

| 类型 | 游戏 |
| --- | --- |
| 经典桌游 | 三国杀（2–8）、UNO（2–8）、斗地主（3）、麻将（4）、卡坦岛（2–8）、领土（2–4）、璀璨宝石（2–4）、毒药（2–7）、跳棋（2–6）、飞行棋（2–4） |
| 派对与实时 | 黄金矿脉（2–6）、台球（2–4）、你画我猜（3–8）、迷你高尔夫（2–6）、Graphwar（2–12） |
| 原创远征 | 秘塔远征（1–4，可单人、多人协作，含关卡、遗物、职业与无尽模式） |

- 台球与迷你高尔夫提供 2D / 3D 两种牌桌，3D 场景可按设备选择画质档位；Graphwar 目前只在桌面牌桌提供。
- 你画我猜提供共享画板：图层、填充、选区移动、贴纸、完整撤销重做，以及可导入导出的自定义词库。
- 除你画我猜外，游戏支持 AI 补位；难度、动作节奏、组队规则在开房时配置。
- 多个游戏支持连续聚会：同一房间换游戏、调整席位，保留连接与记分。

## 玩法与能力

- **联机方式**：本地同屏对局、跨网络联机（临时公网隧道）、局域网调试，以及浏览器直接加入的 Linux 服务器版。
- **AI 桌搭子**：搜索驱动的 AI 席位，以及可接入 LLM 的桌搭子与聊天；模型服务与密钥由玩家本机配置。
- **房间语音**：桌面客户端内置 LiveKit 房间语音，房主配置一次，加入者直接使用。
- **手机与移动端**：手机浏览器牌桌、iOS 原生壳、横竖屏与窄窗口布局。
- **牌桌体验**：回合与行动记录、对局回放、专注模式、新手引导、成就与玩家档案。
- **软件更新**：桌面版支持启动检查更新，可在设置中选择正式版或预览版通道。

## 第一次玩

1. 房主打开桌面客户端，选游戏。自己玩选「本地对局」；和朋友玩选「跨网络联机」，启用临时公网入口并创建房间。
2. 把完整邀请链接发给朋友。电脑在加入入口粘贴链接，手机直接用浏览器打开。房主电脑在游玩期间保持运行和联网。
3. 玩家准备后，房主开始对局。游戏内可按需打开新手引导；按 `F` 切换专注模式，`Esc` 退出，保留游戏和聊天入口。

同一房间可以继续下一局、调整席位或切换游戏。秘塔远征的继续入口在大厅；对局记录与远征存档分别管理。更多操作见[使用指南](docs/getting-started.md)。

## 服务器版

不想让房主电脑一直开着时，可以把权威房间服务放到 Linux 服务器。服务器托管网页客户端，朋友打开网址、输入访问口令即可加入，不需要安装客户端：

```sh
docker run -d --name onlinebg \
  -p 8787:8787 \
  -e ACCESS_PASSWORD=你的口令 \
  -v onlinebg-data:/data \
  ghcr.io/xyxblacg/onlinebgclient-server:server-test
```

镜像由 GitHub Actions 构建并独立发布为「服务器测试版」。访问口令、HTTPS 反向代理、备份升级与语音配置见[服务器版部署](docs/server-edition.md)。

## 想和朋友连麦

双方使用客户端。大厅点击「连麦设置」，或打开「设置 → 声音与语音」。**只有房主配置 LiveKit 项目，加入者不用配置。** 保存配置后新建联机房间，在聊天底部加入房间语音，再主动开启麦克风。

配置步骤、已有房间如何生效、权限与常见问题见[房间语音指南](docs/client-voice.md)。手机浏览器与服务器版页面支持游戏、图片和文字聊天，不提供房间语音；iOS 原生壳提供原生房间语音。

## 技术实现

- **界面**：React + TypeScript + Vite；桌面与 iOS 使用 Tauri 2；3D 台球与球场使用 three.js 与 planck。
- **规则与协议**：游戏规则、状态机、回放与同步协议集中在 [src/domain](src/domain)，牌桌界面在 [src/client](src/client)。
- **权威房间服务**：无界面 Node 服务 [src/server/main.ts](src/server/main.ts) 同时用于桌面托管、局域网调试与服务器版，提供网页静态资源、WebSocket 房间同步、SQLite 存档、附件与语音接口。
- **桌面与移动壳**：[src-tauri](src-tauri) 负责窗口、托盘、自动更新与公网隧道托管；[ios-native](ios-native) 是 iOS 原生壳。
- **质量基线**：类型检查、Lint、样式检查、文档检查与测试统一走 `npm run quality` 和 `npm test`，覆盖范围见[验证](docs/verification.md)。

## 开发

Node.js 版本以 [.node-version](.node-version) 为准；桌面开发需要 Rust 和对应平台的 Tauri 工具链。

```sh
npm ci
npm run desktop          # 桌面开发
npm run desktop:build    # 桌面打包
```

浏览器开发使用 `npm run dev`，地址为 `http://127.0.0.1:1420`。游戏资源与内置服务的准备入口是 `npm run desktop:prepare`，桌面开发和打包会自动调用。

独立服务使用 `npm run build` 后运行 `npm run server`，默认地址 `http://127.0.0.1:8787`；网络配置见[联机运行](docs/network.md)，桌面托管见[临时公网房间](docs/hosting.md)。

```sh
npm run quality          # 类型、Lint、样式与文档检查
npm test                 # 全量测试
npm run build && node scripts/build-server-release.mjs   # 服务器运行资源
docker build -f Dockerfile -t onlinebg-server .            # 服务器镜像
```

| 目录 | 职责 |
| --- | --- |
| [src/domain](src/domain) | 游戏规则、房间引擎、协议、回放与 AI 策略 |
| [src/client](src/client) | 大厅、牌桌、设置、画板与 3D 场景 |
| [src/server](src/server) | 无界面权威房间服务与 HTTP / WebSocket 入口 |
| [src-tauri](src-tauri) | 桌面壳、自动更新、托管与隧道 |
| [ios-native](ios-native) | iOS 原生壳与页面 |
| [upstream](upstream) | 原站资源复用与牌桌改造脚本 |
| [tests](tests) | 单元、集成与界面测试 |

游戏能力以[游戏目录](src/domain/catalogue.ts)为准，架构入口见[架构](docs/architecture.md)。

## 文档

| 主题 | 入口 |
| --- | --- |
| 入门与操作 | [使用指南](docs/getting-started.md)、[手机版与电脑版差异](docs/mobile-desktop-differences.md) |
| 联机与部署 | [临时公网房间](docs/hosting.md)、[联机运行](docs/network.md)、[服务器版](docs/server-edition.md)、[联机诊断](docs/platform-network-diagnostics.md) |
| 功能与玩法 | [秘塔远征](docs/arcade.md)、[黄金矿脉](docs/miner.md)、[台球](docs/pool-plan.md)、[你画我猜与迷你高尔夫](docs/party-games.md)、[麻将](docs/mahjong.md) |
| AI | [AI 运行与凭据](docs/ai-runtime.md)、[桌搭子与社交](docs/social-stage-llm-plan.md) |
| 工程 | [架构](docs/architecture.md)、[验证](docs/verification.md)、[发布构建](docs/release-workflow.md)、[文档索引](docs/README.md) |

## 发布

桌面安装包、签名更新清单与 SHA256 校验文件发布在 [GitHub Releases](https://github.com/XYXBlAcG/OnlineBGClient/releases)。桌面每个版本只有一个 Release，正式版与预览版通过标签区分；客户端可在设置中选择更新通道。发布流程见[构建工作流](docs/release-workflow.md)。

服务器镜像独立发布为滚动预发布标签 `server-test`，不影响桌面正式版。

## 许可

本仓库自有代码以 [AGPL-3.0](LICENSE) 发布。上游复用的游戏资源、桌游商标与第三方依赖不在该许可范围内，边界见 [第三方声明](THIRD-PARTY-NOTICES.md)。

感谢 [Hullqin 桌游](https://game.hullqin.cn/)；复用资源与自研牌桌的边界见[原站资源](upstream/README.md)。

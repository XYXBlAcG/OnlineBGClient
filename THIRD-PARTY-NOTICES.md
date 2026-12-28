# 第三方资源与商标声明

本仓库的**自有代码**以 GNU Affero General Public License v3.0（AGPL-3.0）发布，全文见 [LICENSE](LICENSE)。

该许可**不覆盖**下列第三方资源、商标与依赖。它们各自保留原有权利。

## 1. 上游复用资源

`upstream/` 与 `public/upstream/` 下的 JavaScript、CSS、图片与模块清单，来自 [Hullqin 桌游](https://game.hullqin.cn/) 的公开构建产物，按 `upstream/manifest.json` 中记录的 SHA-256 固定。

覆盖以下 8 款游戏的规则与界面资源：UNO、三国杀、斗地主、卡坦岛、璀璨宝石、毒药、飞行棋、跳棋。

- 这些资源的版权归原作者所有，**不在本仓库 AGPL-3.0 的授权范围内**。
- 本仓库不随附对这些资源的再许可。分发、公开部署或商用前，应自行取得原作者授权。
- 应用内「关于」页保留了指向原作的入口。

## 2. 桌游名称、商标与规则

UNO、三国杀、卡坦岛（Catan）、璀璨宝石（Splendor）、领土（Dominion）、麻将、斗地主、飞行棋、跳棋等名称与商标归各自权利人所有。

本项目是非官方的数字化实现，与上述权利人无关联，也未获其背书。AGPL-3.0 只覆盖本项目代码，不授予任何商标、桌游 IP 或规则文本的使用权。

## 3. 美术与 3D 资产

| 来源 | 内容 | 许可 |
| --- | --- | --- |
| Kenney | Particle Pack | CC0 1.0，见 `public/art/Kenney-LICENSE.txt` |
| 0x72 (Robert) | 16x16 DungeonTileset II | CC0 1.0，见 `public/art/0x72-LICENSE.txt` |
| Vuena | Free Apartment Props | CC0，见 `src/assets/scene3d/APARTMENT-LICENSE.txt` |
| Kit Cidade Lowpoly | 城市低模 | CC0，见 `src/assets/scene3d/CITY-LICENSE.txt` |
| Poly Haven | HDRI 环境贴图 | CC0 |
| Twemoji | Emoji 图形（经 `@twemoji/api`） | CC-BY-4.0，需保留署名 |

3D 资产汇总见 `src/assets/scene3d/LICENSE.md`。

## 4. 字体

界面优先使用系统字体。字体包（`npm run fonts:pack`）会把以下字体打包供缺失时下载：

- `SFNS.woff2`（Apple San Francisco 系统字体）
- `PingFangSC-Regular.woff2`、`PingFangSC-Semibold.woff2`（Apple 苹方）

**需要复核**：Apple 系统字体的许可通常限定在 Apple 品牌设备上使用，跨平台再分发可能不符合其条款。公开分发前建议改为只依赖系统字体，或替换为可再分发的开源字体（例如 Noto Sans SC、思源黑体）。

## 5. 第三方依赖

直接生产依赖及其许可（版本以 `package.json` 与 `package-lock.json` 为准）：

```text
@kobalab/majiang-core               MIT
@radix-ui/react-*                   MIT
@soundtouchjs/audio-worklet         MPL-2.0
@tauri-apps/api                     Apache-2.0 OR MIT
@tauri-apps/plugin-*                MIT OR Apache-2.0
@twemoji/api                        MIT AND CC-BY-4.0
@use-gesture/react                  MIT
animejs                             MIT
browser-image-compression           MIT
companion-core                     作者自有共享内核，见下
fflate                              MIT
idb                                 ISC
image-size                          MIT
livekit-client                      Apache-2.0
livekit-server-sdk                  Apache-2.0
mathjs                              Apache-2.0
mathlive                            MIT
munkres                             MIT
pixi-filters                        MIT
pixi.js                             MIT
planck                              MIT
qrcode                              MIT
rbush                               MIT
react / react-dom                   MIT
seedrandom                          MIT
three                               MIT
uuid                                MIT
ws                                  MIT
zod                                 MIT
```

间接依赖的许可见 `package-lock.json` 与各包自带声明。`companion-core` 是作者自有的共享内核（<https://github.com/XYXBlAcG/companion-core>），随本仓库以相同条款发布；该仓库自身尚未声明许可证，发布前应补齐。

## 6. AGPL 第 13 条与源码获取

AGPL-3.0 要求：通过网络与修改版交互的用户，应能获得对应的源代码。本项目的「关于」页提供项目仓库链接；服务器版部署者应确保该链接可达，或在部署页面提供等价的源码入口。

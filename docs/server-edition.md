# 服务器版（Linux 测试版）

把权威房间服务放到 Linux 服务器上，玩家用浏览器打开地址即可开房和加入，不需要安装客户端。镜像由 [Server image](../.github/workflows/server.yml) 自动构建，独立发布为「服务器测试版」，不占桌面正式版 Release。

服务入口与桌面「跨网络联机」共用同一份代码：网页客户端由服务器托管，房间、回放、存档、AI 与语音接口都在 [服务器入口](../src/server/main.ts)；浏览器连接协议与桌面版一致。

## 快速启动

```sh
docker pull ghcr.io/xyxblacg/onlinebgclient-server:server-test
docker run -d --name onlinebg \
  -p 8787:8787 \
  -e ACCESS_PASSWORD=替换为访问口令 \
  -v onlinebg-data:/data \
  ghcr.io/xyxblacg/onlinebgclient-server:server-test
```

浏览器打开 `http://服务器地址:8787`，输入访问口令后进入。`/health` 始终公开，返回版本、房间数与是否要求口令。

## 环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `ACCESS_PASSWORD` | 空 | 访问口令。设置后网页与 WebSocket 都需要口令；为空时任何人可进入，只应在内网使用 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `PORT` | `8787` | 监听端口 |
| `DATA_ROOT` | `/data` | 房间存档、远征存档与附件目录，需挂载持久卷 |
| `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | 空 | 可选，开启原生房间语音 |
| `TZ` | 镜像默认 | 影响日志时间 |

访问口令在启动时读取，修改后重启容器生效。连续输错 10 次会限速 60 秒。口令通过 HttpOnly Cookie 保存 30 天；部署在 HTTPS 反向代理后会自动加 `Secure`。

## HTTPS 与反向代理

语音需要浏览器安全上下文（HTTPS），公网使用请配置反向代理并转发 WebSocket。代理需保留 `Upgrade`/`Connection` 头，并设置 `X-Forwarded-Proto`。

Caddy：

```caddyfile
game.example.com {
  reverse_proxy 127.0.0.1:8787
}
```

Nginx：

```nginx
server {
  listen 443 ssl;
  server_name game.example.com;
  # ssl_certificate 与 ssl_certificate_key 按证书位置填写
  location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

## 数据与升级

- 所有持久状态在 `DATA_ROOT`：`rooms.sqlite`（房间与远征存档）与 `attachments/`（聊天图片）。
- 备份：停容器后复制卷，或在线执行 SQLite 备份；升级只替换镜像，保留同一卷即可。
- 升级：

```sh
docker pull ghcr.io/xyxblacg/onlinebgclient-server:server-test
docker rm -f onlinebg
docker run -d --name onlinebg ... ghcr.io/xyxblacg/onlinebgclient-server:server-test
```

服务器版没有自动更新，版本以镜像标签与 `/health` 的 `version` 为准。

首次发布后需要在 GitHub 仓库的 Packages 设置里把 `onlinebgclient-server` 镜像可见性改为 Public，朋友才能直接 `docker pull`；私有状态下需要 `docker login ghcr.io`。

## 安全边界

- 服务器没有账号体系：访问口令只保护入口，进房仍使用邀请令牌；公开测试时请使用长口令或再加一层反向代理认证／内网访问。
- 任意进入者都可以创建房间；不需要的房间可在牌桌结束并关闭。
- AI 的模型配置与密钥由玩家浏览器发送、服务端不持久化；语音密钥通过环境变量配置在服务器上。
- 日志不记录邀请令牌和访问口令。

## 实现入口

- [服务器入口与门禁](../src/server/main.ts)、[访问口令实现](../src/server/access.ts)、[口令测试](../tests/server-access.test.ts)
- [镜像构建](../Dockerfile)、[服务器资源构建脚本](../scripts/build-server-release.mjs)、[发布工作流](../.github/workflows/server.yml)
- 浏览器端连接与邀请：[客户端入口](../src/main.tsx)、[连接](../src/client/connection.ts)

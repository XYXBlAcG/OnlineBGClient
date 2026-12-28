import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Room } from "../src/domain/room";
import { PregamePanel } from "../src/client/PregamePanel";

it("所有游戏共用带房间摘要、席位卡和准备操作的准备界面", () => {
  const room = new Room("pregame-panel", {
      kind: "expedition",
      humans: 1,
      ai: [{ difficulty: "hard", name: "远征 AI" }],
      team: false,
      training: false,
    }),
    token = room.claim("房主"),
    html = renderToStaticMarkup(
      <PregamePanel
        snapshot={room.snapshot(token)}
        starting={false}
        onReady={() => {}}
        onStart={() => {}}
        onSeatChange={() => {}}
        onChatAiSeatChange={() => {}}
        onChatEnabledChange={() => {}}
        onOpenAiSettings={() => {}}
      />,
    );
  expect(html).toContain("pregame-panel");
  expect(html).toContain("pregame-seat-card");
  expect(html).toContain("开始对局");
  expect(html).toContain("聊天 AI");
  expect(html).toContain("AI 驱动");
  expect(html).toContain("启用 AI 聊天");
  expect(html).toContain("准备");
  expect(html).not.toContain("pregame-emblem");
  expect(html).not.toContain("dialog");
});

it("hideLlm 关闭时准备界面不出现任何 AI 聊天或 LLM 驱动入口", () => {
  const room = new Room("pregame-llm-hidden", {
    kind: "uno",
    humans: 1,
    ai: [{ difficulty: "normal", name: "AI 一号" }],
    team: false,
    training: false,
  });
  const token = room.claim("房主");
  const html = renderToStaticMarkup(
    <PregamePanel
      snapshot={room.snapshot(token)}
      starting={false}
      showLlm={false}
      onReady={() => {}}
      onStart={() => {}}
      onSeatChange={() => {}}
      onChatAiSeatChange={() => {}}
      onChatEnabledChange={() => {}}
      onOpenAiSettings={() => {}}
    />,
  );
  expect(html).not.toContain("启用 AI 聊天");
  expect(html).not.toContain("AI 驱动");
  expect(html).not.toContain("接入");
  expect(html).not.toContain("LLM");
});

it("离线保留席位不算就绪，重连后恢复原准备状态，旁观者不能准备", () => {
  const room = new Room("friends", {
    kind: "uno",
    humans: 2,
    ai: [{ difficulty: "normal", name: "青竹" }],
    team: false,
    training: false,
  });
  const host = room.claim("小楼");
  const render = (token: string, network = true) =>
    renderToStaticMarkup(
      <PregamePanel
        snapshot={room.snapshot(token)}
        starting={false}
        showLlm={false}
        onInvite={network ? () => {} : undefined}
        onReady={() => {}}
        onStart={() => {}}
        onSeatChange={() => {}}
      />,
    );
  expect(render(host, false)).not.toContain("邀请好友");
  expect(render(host)).toContain("邀请好友");
  expect(render(host)).toContain("席位 2 类型");
  const guest = room.claim("秋月");
  room.setReady(guest, true);
  expect(render(host)).not.toContain("席位 2 类型");
  expect(render(host)).toContain("3 个席位已就绪");
  room.disconnect(guest);
  const waiting = render(host);
  expect(waiting).toContain("2 个席位已就绪");
  expect(waiting).toContain("离线 · 保留席位");
  expect(waiting).toContain("等待秋月重新连接");
  expect(waiting).not.toContain("席位 2 类型");
  room.claim("秋月", guest);
  expect(render(host)).toContain("3 个席位已就绪");
  const viewer = render(room.watch("青山"));
  expect(viewer).toContain("你正在旁观");
  expect(viewer).not.toContain("开始对局");
  expect(viewer).not.toContain(">准备</button>");
  expect(render(host)).toContain("青山");
});

it("本地单人房不出现准备、取消准备或等待文案，只保留配置和开始对局", () => {
  const room = new Room("solo-local", {
    kind: "scmj",
    humans: 1,
    ai: [
      { difficulty: "normal", name: "" },
      { difficulty: "normal", name: "" },
      { difficulty: "normal", name: "" },
    ],
    team: false,
    training: false,
  });
  const token = room.claim("我");
  const html = renderToStaticMarkup(
    <PregamePanel
      local
      snapshot={room.snapshot(token)}
      starting={false}
      showLlm={false}
      onReady={() => {}}
      onStart={() => {}}
      onSeatChange={() => {}}
    />,
  );
  expect(html).toContain("开始对局");
  expect(html).toContain("麻将");
  expect(html).toContain("pregame-seat-card");
  expect(html).not.toContain("取消准备");
  expect(html).not.toContain(">准备</button>");
  expect(html).not.toContain("等待开局");
  expect(html).not.toContain("所有玩家已准备");
  expect(html).not.toContain("已准备");
  expect(html).not.toContain("4/4");
});

it("本地多人房仍逐人确认准备", () => {
  const room = new Room("solo-multi-local", {
    kind: "uno",
    humans: 2,
    ai: [{ difficulty: "normal", name: "青竹" }],
    team: false,
    training: false,
  });
  const host = room.claim("房主");
  room.claim("朋友");
  const html = renderToStaticMarkup(
    <PregamePanel
      local
      snapshot={room.snapshot(host)}
      starting={false}
      showLlm={false}
      onReady={() => {}}
      onStart={() => {}}
      onSeatChange={() => {}}
    />,
  );
  expect(html).toContain("取消准备");
  expect(html).toContain("等待朋友准备");
  expect(html).toContain("2/3");
});

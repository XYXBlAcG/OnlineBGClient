// @vitest-environment jsdom
import React from "react";
import {
  act,
  create,
  type ReactTestInstance,
  type ReactTestRenderer,
} from "react-test-renderer";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { ChatPanel } from "../src/client/ChatPanel";
import { ChatMessageView } from "../src/client/social/ChatMessageView";
import { RoomReplies } from "../src/client/RoomReplies";
import { defaultPreferences } from "../src/client/preferences";
import { Room } from "../src/domain/room";
import type { ChatMessage } from "../src/domain/social";

const textMessage = (
  overrides: Partial<ChatMessage> = {},
): ChatMessage =>
  ({
    type: "text",
    id: "m1",
    sequence: 1,
    sender: "a",
    name: "甲",
    time: Date.UTC(2026, 11, 16, 12, 34),
    text: "大家好！",
    source: "human",
    ...overrides,
  }) as ChatMessage;

it("renders grouped chat identities, avatars and minute timestamps", () => {
  const time = Date.UTC(2026, 11, 16, 12, 34);
  const own = renderToStaticMarkup(
    <ChatMessageView
      message={textMessage({ sender: "me", name: "我", time })}
      ownId="me"
      serverTime={time}
    />,
  );
  expect(own).toContain("chat-message-entry");
  expect(own).toContain("own-message");
  expect(own).not.toContain("chat-message-avatar");
  expect(own).toContain(">我</small>");
  const label = new Date(time).toLocaleTimeString([], {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
  });
  expect(own).toMatch(new RegExp(`<time[^>]*>${label}</time>`));

  const other = renderToStaticMarkup(
    <ChatMessageView
      message={textMessage({ sender: "b", name: "秋月", time })}
      ownId="me"
      serverTime={time}
      avatar="🐱"
    />,
  );
  expect(other).toContain("chat-message-avatar");
  expect(other).toContain("🐱");
  expect(other).toContain("秋月");
  expect(other).not.toContain("own-message");

  const continuation = renderToStaticMarkup(
    <ChatMessageView
      message={textMessage({ sender: "b", name: "秋月", time, id: "m2", sequence: 2 })}
      ownId="me"
      serverTime={time}
      continuation
    />,
  );
  expect(continuation).toContain('data-continuation="true"');
  expect(continuation).not.toContain("chat-message-meta");
});

const setupRoom = () => {
  const room = new Room("chat-panel", {
    kind: "uno",
    humans: 2,
    ai: [],
    team: false,
    training: false,
  });
  const host = room.claim("我");
  const guest = room.claim("秋月", undefined, "🐱");
  return { room, host, guest };
};

const preferences = {
  ...defaultPreferences,
  chatVisible: true,
  messageSound: false,
  systemNotifications: false,
};

it("shows an empty chat state and groups nearby messages from one sender", async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, String(value)),
    removeItem: (key: string) => storage.delete(key),
    clear: () => storage.clear(),
  });
  const { room, host, guest } = setupRoom();
  let renderer: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <ChatPanel
        snapshot={room.snapshot(host)}
        preferences={preferences}
        onText={vi.fn()}
        onUnread={vi.fn()}
        onClose={vi.fn()}
        showClose={false}
      />,
    );
  });
  const root = renderer!.root;
  expect(root.findByProps({ className: "chat-empty" }).findByType("p").children).toEqual([
    "还没有消息",
  ]);
  const log = root.findByProps({ className: "chat-messages" });
  expect(log.props.role).toBe("log");
  expect(log.props["aria-label"]).toBe("聊天消息");
  expect(root.findAllByType("h2")).toHaveLength(0);

  room.chat(host, "m1", "大家好！");
  room.chat(host, "m2", "准备开一局");
  room.chat(guest, "m3", "来啦");
  await act(async () => {
    renderer!.update(
      <ChatPanel
        snapshot={room.snapshot(host)}
        preferences={preferences}
        onText={vi.fn()}
        onUnread={vi.fn()}
        onClose={vi.fn()}
        showClose={false}
      />,
    );
  });
  const views = renderer!.root.findAllByType(ChatMessageView);
  expect(views).toHaveLength(3);
  expect(views[0].props.continuation).toBe(false);
  expect(views[1].props.continuation).toBe(true);
  expect(views[2].props.continuation).toBe(false);
  expect(views[2].props.avatar).toBe("🐱");

  const snapshot = room.snapshot(host);
  const spaced = {
    ...snapshot,
    chat: snapshot.chat.map((message, index) =>
      index === 1 ? { ...message, time: message.time + 6 * 60 * 1000 } : message,
    ),
  };
  await act(async () => {
    renderer!.update(
      <ChatPanel
        snapshot={spaced}
        preferences={preferences}
        onText={vi.fn()}
        onUnread={vi.fn()}
        onClose={vi.fn()}
        showClose={false}
      />,
    );
  });
  expect(
    renderer!.root.findAllByType(ChatMessageView)[1].props.continuation,
  ).toBe(false);
  act(() => renderer!.unmount());
  vi.unstubAllGlobals();
});

it("shows the quick reply sender and cools down after sending", async () => {
  const { room, host, guest } = setupRoom();
  let renderer: ReactTestRenderer;
  const onText = vi.fn();
  await act(async () => {
    renderer = create(
      <RoomReplies snapshot={room.snapshot(host)} onText={onText} />,
    );
  });
  expect(
    renderer!.root.findByProps({ "aria-label": "发送到房间聊天" }),
  ).toBeTruthy();

  room.chat(guest, "reply-1", "大家好！");
  await act(async () => {
    renderer!.update(
      <RoomReplies snapshot={room.snapshot(host)} onText={onText} />,
    );
  });
  const status = renderer!.root.findByProps({ role: "status" });
  const text = (node: ReactTestInstance | string): string =>
    typeof node === "string" ? node : node.children.map(text).join("");
  const rendered = status.children.map(text).join("");
  expect(rendered).toContain("🐱");
  expect(rendered).toContain("秋月");
  expect(rendered).toContain("大家好！");

  const chip = renderer!.root.find(
    (node) => node.type === "button" && node.props.title === "发送到房间聊天：等我一下",
  );
  await act(async () => {
    chip.props.onClick();
  });
  expect(onText).toHaveBeenCalledWith("等我一下");
  expect(
    renderer!.root.findAll(
      (node) => node.type === "button" && node.props["aria-disabled"] === true,
    ),
  ).toHaveLength(2);
  act(() => renderer!.unmount());
});

// @vitest-environment jsdom
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { ChatPanel } from "../src/client/ChatPanel";
import { defaultPreferences } from "../src/client/preferences";
import { Room } from "../src/domain/room";

const setupRoom = () => {
  const room = new Room("chat-compact", {
    kind: "uno",
    humans: 2,
    ai: [],
    team: false,
    training: false,
  });
  const host = room.claim("我");
  const guest = room.claim("秋月", undefined, "🐱");
  room.chat(host, "m1", "第一条");
  room.chat(guest, "m2", "第二条");
  room.chat(host, "m3", "第三条");
  return { room, host, guest };
};

it("starts compact, expands on demand or input focus, and resets when hidden", async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, String(value)),
    removeItem: (key: string) => storage.delete(key),
    clear: () => storage.clear(),
  });
  const { room, host } = setupRoom();
  const preferences = {
    ...defaultPreferences,
    chatVisible: true,
    messageSound: false,
    systemNotifications: false,
  };
  const onClose = vi.fn();
  const snapshot = room.snapshot(host);
  let renderer: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <ChatPanel
        snapshot={snapshot}
        preferences={preferences}
        onText={vi.fn()}
        onUnread={vi.fn()}
        onClose={onClose}
        showClose={false}
      />,
    );
  });
  const root = renderer!.root;
  const panel = () => root.findByProps({ className: "chat-panel" });
  const input = () => root.findByProps({ "aria-label": "消息" });
  expect(panel().props["data-compact"]).toBe("true");

  const head = root.findByProps({ className: "chat-compact-head" });
  const toggle = head.findByProps({ className: "chat-compact-toggle" });
  expect(toggle.props.children).toBe("展开聊天");
  const close = head.findByProps({ className: "chat-compact-close" });
  expect(close.props["aria-label"]).toBe("收起聊天");
  await act(async () => close.props.onClick());
  expect(onClose).toHaveBeenCalledTimes(1);

  await act(async () => input().props.onChange({ currentTarget: { value: "草稿保留", selectionStart: 4 } }));
  expect(input().props.value).toBe("草稿保留");
  await act(async () => toggle.props.onClick());
  expect(panel().props["data-compact"]).toBe("false");
  expect(input().props.value).toBe("草稿保留");

  await act(async () => {
    renderer!.update(
      <ChatPanel
        snapshot={snapshot}
        preferences={{ ...preferences, chatVisible: false }}
        onText={vi.fn()}
        onUnread={vi.fn()}
        onClose={onClose}
        showClose={false}
      />,
    );
  });
  expect(panel().props["data-compact"]).toBe("true");
  await act(async () => {
    renderer!.update(
      <ChatPanel
        snapshot={snapshot}
        preferences={preferences}
        onText={vi.fn()}
        onUnread={vi.fn()}
        onClose={onClose}
        showClose={false}
      />,
    );
  });
  expect(input().props.value).toBe("草稿保留");
  await act(async () => input().props.onFocus());
  expect(panel().props["data-compact"]).toBe("false");
  expect(input().props.value).toBe("草稿保留");
  act(() => renderer!.unmount());
  vi.unstubAllGlobals();
});

// @vitest-environment jsdom
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { FocusControls } from "../src/client/FocusControls";
import { MobileJoin } from "../src/client/MobileJoin";
import { PregamePanel } from "../src/client/PregamePanel";
import { defaultPreferences } from "../src/client/preferences";
import { Room } from "../src/domain/room";
import {
  BackIcon,
  ChatIcon,
  CheckIcon,
  CollapseIcon,
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  FullscreenIcon,
  ImageIcon,
  InfoIcon,
  MenuIcon,
  MoreIcon,
  QuickPhraseIcon,
  RecordsIcon,
  SendIcon,
  SettingsIcon,
  SlashCommandIcon,
  TrashIcon,
} from "../src/client/ui/icons";

const parse = (html: string) => {
  const host = document.createElement("div");
  host.innerHTML = html;
  return host;
};

it("shared icons render as decorative inline svg without text labels", () => {
  const all = [
    BackIcon,
    ChatIcon,
    CheckIcon,
    CollapseIcon,
    CopyIcon,
    DownloadIcon,
    EyeIcon,
    FullscreenIcon,
    ImageIcon,
    InfoIcon,
    MenuIcon,
    MoreIcon,
    QuickPhraseIcon,
    RecordsIcon,
    SendIcon,
    SettingsIcon,
    SlashCommandIcon,
    TrashIcon,
  ];
  for (const Icon of all) {
    const host = parse(renderToStaticMarkup(<Icon />));
    const svg = host.querySelector("svg");
    expect(svg, Icon.name).not.toBeNull();
    expect(svg!.getAttribute("aria-hidden")).toBe("true");
    expect(svg!.getAttribute("focusable")).toBe("false");
    expect(svg!.textContent).toBe("");
  }
});

it("immersive controls expose icon buttons with full accessible names", () => {
  const host = parse(
    renderToStaticMarkup(
      <FocusControls
        onExit={() => {}}
        onChat={() => {}}
        onEnd={() => {}}
        unread={12}
      />,
    ),
  );
  const exit = host.querySelector('button[aria-label="退出沉浸"]')!;
  expect(exit.getAttribute("title")).toBe("退出沉浸");
  expect(exit.querySelector("svg")).not.toBeNull();
  expect(exit.querySelector("kbd")?.textContent).toBe("Esc");
  const chat = host.querySelector('button[aria-label="聊天 · 12"]')!;
  expect(chat.getAttribute("title")).toBe("聊天");
  expect(chat.querySelector("svg")).not.toBeNull();
  expect(chat.querySelector(".room-action-badge")?.textContent).toBe("12");
  const more = host.querySelector('summary[aria-label="对局操作"]')!;
  expect(more.getAttribute("title")).toBe("对局操作");
  expect(more.querySelector("svg")).not.toBeNull();
  expect(host.textContent).toContain("结束对局");
});

it("pre-game copy invite uses a copy icon that turns into a check after copying", () => {
  const room = new Room("icons-invite", {
    kind: "uno",
    humans: 2,
    ai: [],
    team: false,
    training: false,
  });
  const token = room.claim("房主");
  const render = (inviteCopied: boolean) =>
    parse(
      renderToStaticMarkup(
        <PregamePanel
          snapshot={room.snapshot(token)}
          starting={false}
          showLlm={false}
          onInvite={() => {}}
          onCopyInvite={() => {}}
          inviteCopied={inviteCopied}
          onReady={() => {}}
          onStart={() => {}}
          onSeatChange={() => {}}
        />,
      ),
    );
  const idle = render(false).querySelector(".pregame-copy-button")!;
  expect(idle.getAttribute("aria-label")).toBe("复制邀请");
  expect(idle.getAttribute("title")).toBe("复制邀请");
  expect(idle.querySelector("svg")).not.toBeNull();
  expect(idle.textContent).toBe("");
  expect(idle.hasAttribute("data-copied")).toBe(false);
  const copied = render(true).querySelector(".pregame-copy-button")!;
  expect(copied.getAttribute("aria-label")).toBe("已复制邀请");
  expect(copied.getAttribute("data-copied")).toBe("true");
  expect(copied.textContent).toBe("");
  expect(render(false).textContent).toContain("邀请好友");
});

it("mobile join shows a back arrow button with its spoken label", () => {
  vi.stubGlobal("localStorage", {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  });
  const host = parse(
    renderToStaticMarkup(
      <MobileJoin
        preferences={defaultPreferences}
        onPreferencesChange={() => {}}
        room="演示房间"
        service="http://localhost:8789"
        busy={false}
        onJoin={() => {}}
        onBack={() => {}}
      />,
    ),
  );
  const back = host.querySelector(".join-back")!;
  expect(back.getAttribute("aria-label")).toBe("返回大厅");
  expect(back.getAttribute("title")).toBe("返回大厅");
  expect(back.querySelector("svg")).not.toBeNull();
  expect(back.textContent).toBe("");
  vi.unstubAllGlobals();
});

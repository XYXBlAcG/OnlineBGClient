// @vitest-environment jsdom
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { defaultPreferences } from "../src/client/preferences";
import { ChatComposer } from "../src/client/social/ChatComposer";
import { Room } from "../src/domain/room";

const renderComposer = async () => {
  const room = new Room("chat-composer", {
    kind: "uno",
    humans: 1,
    ai: [{ difficulty: "easy", name: "" }],
    team: false,
    training: false,
  });
  const token = room.claim("我");
  let renderer: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <ChatComposer
        snapshot={room.snapshot(token)}
        preferences={defaultPreferences}
        onText={vi.fn()}
        onBannerDisplay={vi.fn()}
      />,
    );
  });
  return renderer!;
};

const input = (renderer: ReactTestRenderer) =>
  renderer.root.findByProps({ "aria-label": "消息" });

const change = async (renderer: ReactTestRenderer, value: string) => {
  await act(async () => {
    input(renderer).props.onChange({
      currentTarget: { value, selectionStart: value.length },
    });
  });
};

const press = async (renderer: ReactTestRenderer, key: string) => {
  const preventDefault = vi.fn();
  await act(async () => {
    input(renderer).props.onKeyDown({ key, preventDefault });
  });
  return preventDefault;
};

it("fills a player mention with arrows and Tab", async () => {
  const renderer = await renderComposer();
  await change(renderer, "@");

  const options = renderer.root.findByProps({ role: "listbox" }).findAllByProps({
    role: "option",
  });
  expect(options.map((option) => option.props.children[0].props.children)).toEqual([
    "@我",
    "@青竹",
  ]);

  await press(renderer, "ArrowDown");
  const tab = await press(renderer, "Tab");
  expect(tab).toHaveBeenCalled();
  expect(input(renderer).props.value).toBe("@青竹 ");
  act(() => renderer.unmount());
});

it("fills a command with Tab", async () => {
  const renderer = await renderComposer();
  await change(renderer, "/r");
  const tab = await press(renderer, "Tab");
  expect(tab).toHaveBeenCalled();
  expect(input(renderer).props.value).toBe("/roll ");
  act(() => renderer.unmount());
});

it("places an icon-only send button inside the input field", async () => {
  const renderer = await renderComposer();
  const field = renderer.root.findByProps({ className: "chat-composer-field" });
  const send = () =>
    field.findByProps({ "aria-label": "发送" }) as unknown as {
      type: string;
      props: { disabled?: boolean; title?: string; type?: string };
      findAllByType: (type: string) => unknown[];
    };
  expect(send().type).toBe("button");
  expect(send().props.type).toBe("submit");
  expect(send().props.title).toBe("发送");
  expect(send().props.disabled).toBe(true);
  expect(field.findAllByType("svg").length).toBeGreaterThan(0);
  await change(renderer, "你好");
  expect(send().props.disabled).toBe(false);
  act(() => renderer.unmount());
});

it("keeps the composer tools as named icon buttons", async () => {
  const renderer = await renderComposer();
  for (const label of ["常用语", "指令", "显示设置"]) {
    const button = renderer.root.findByProps({ "aria-label": label });
    expect(button.props.className).toContain("chat-tool-button");
    expect(button.props.title).toBe(label);
  }
  act(() => renderer.unmount());
});

it("ignores Enter while an IME composition is active", async () => {
  const renderer = await renderComposer();
  await change(renderer, "ni");
  const preventDefault = vi.fn();
  await act(async () => {
    input(renderer).props.onKeyDown({
      key: "Enter",
      keyCode: 229,
      nativeEvent: { isComposing: true },
      preventDefault,
    });
  });
  expect(preventDefault).toHaveBeenCalled();
  expect(input(renderer).props.value).toBe("ni");
  act(() => renderer.unmount());
});

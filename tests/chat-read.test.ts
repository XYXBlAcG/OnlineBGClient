import { it, expect } from "vitest";
import { Room } from "../src/domain/room";
import { chatMemberId, ChatReadState } from "../src/client/chat-read";
it("excludes own messages and tracks unread beyond the retained list and reconnection", () => {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
  const state = new ChatReadState("room:identity", storage);
  state.mark(200, 100);
  expect(state.unread(405, 202)).toBe(103);
  expect(new ChatReadState("room:identity", storage).unread(406, 203)).toBe(
    103,
  );
  state.mark(406, 203);
  expect(state.unread(407, 204)).toBe(0);
  expect(new ChatReadState("room:other", storage).unread(407, 100)).toBe(307);
});

it("旁观者按独立身份记录已读，前一位退出后仍能识别自己的消息", () => {
  const room = new Room("read", {
    kind: "uno",
    humans: 2,
    ai: [],
    team: false,
    training: false,
  });
  const player = room.claim("房主");
  const first = room.watch("甲");
  const second = room.watch("乙");
  const own = chatMemberId(room.snapshot(second));
  expect(own).toBe(room.member(second).id);
  expect(own).not.toBe(chatMemberId(room.snapshot(player)));
  expect(own).not.toBe(chatMemberId(room.snapshot(first)));
  room.leave(first);
  room.chat(second, "hello", "观战中");
  expect(chatMemberId(room.snapshot(second))).toBe(own);
  expect(room.snapshot(player).chat.at(-1)?.sender).toBe(own);
});

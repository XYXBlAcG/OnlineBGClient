import { expect, it } from "vitest";
import { Gateway } from "../src/domain/gateway";
import { Room } from "../src/domain/room";
import { recordSeriesRound } from "../src/domain/series";
import { latestReply } from "../src/client/round-replies";

function friends(network = true) {
  const gateway = new Gateway({ network });
  const room = new Room("friends", {
    kind: "uno",
    humans: 2,
    ai: [],
    team: false,
    training: false,
  });
  gateway.rooms.set(room.id, room);
  const owner = room.claim("小楼");
  const guest = room.claim("秋月");
  const start = () =>
    gateway.handle(
      { type: "start", token: owner },
      { room: room.id, token: owner },
    );
  room.setReady(guest, true);
  return { room, owner, guest, start };
}

it("联机每局单独准备，取消、离线和恢复身份均由房间校验", () => {
  const { room, owner, guest, start } = friends();
  room.disconnect(guest);
  expect(start).toThrow("在线并准备");
  room.claim("秋月", guest);
  start();
  room.end(owner);
  expect(room.snapshot(owner).seats.map((s) => s.ready)).toEqual([true, false]);
  expect(start).toThrow("在线并准备");
  room.setReady(guest, true);
  room.setReady(guest, false);
  expect(start).toThrow("在线并准备");
  room.setReady(guest, true);
  start();
  expect(room.snapshot(guest).playing).toBe(true);
});

it("本地同屏仍可直接开始下一局", () => {
  const { room, owner, start } = friends(false);
  start();
  room.end(owner);
  start();
  expect(room.snapshot(owner).playing).toBe(true);
});

it("换人后同一席位不沿用前一位朋友的胜场", () => {
  const { room, owner, guest } = friends();
  room.series = recordSeriesRound(null, "uno", 2, [1]);
  room.leave(guest);
  room.claim("新玩家");
  expect(room.snapshot(owner).series).toBeNull();
});

it("用聊天序号筛选新回应，普通聊天和历史回应不弹出，换游戏后消息仍保留", () => {
  const { room, guest, owner } = friends();
  room.chat(guest, "first", "打得漂亮！");
  const cursor = room.snapshot(owner).chatSequence;
  room.chat(guest, "second", "普通消息");
  expect(latestReply(room.snapshot(owner).chat, cursor)).toBeUndefined();
  room.chat(guest, "third", "等我一下");
  const snapshot = room.snapshot(owner);
  expect(latestReply(snapshot.chat, cursor)).toMatchObject({
    name: "秋月",
    text: "等我一下",
  });
  const members = snapshot.seats.map((s) => s.id);
  room.changeGame(owner, {
    config: {
      ...room.config,
      kind: "scmj",
      ai: [
        { name: "甲", difficulty: "normal" },
        { name: "乙", difficulty: "normal" },
      ],
    },
    retain: members,
    members,
    endCurrent: false,
  });
  expect(room.snapshot(guest).actor).toBe(1);
  expect(room.snapshot(guest).chat).toEqual(snapshot.chat);
});

it("桌面回应只建议回复他人的原话，不重复回答或重放聊天记录", async () => {
  const { quickAnswer } = await import("../src/client/round-replies");
  const { room, guest, owner } = friends();
  room.chat(guest, "hello", "大家好！");
  const snapshot = room.snapshot(owner);
  const greeting = latestReply(snapshot.chat, 0, true);
  expect(quickAnswer(greeting, snapshot.seats[0].id)).toBe("你好呀！");
  expect(quickAnswer(greeting, snapshot.seats[1].id)).toBeUndefined();
  room.chat(owner, "response", "你好呀！");
  const chat = room.snapshot(guest).chat;
  expect(latestReply(chat, snapshot.chatSequence)).toBeUndefined();
  const answer = latestReply(chat, snapshot.chatSequence, true);
  expect(answer?.text).toBe("你好呀！");
  expect(quickAnswer(answer, snapshot.seats[1].id)).toBeUndefined();
});

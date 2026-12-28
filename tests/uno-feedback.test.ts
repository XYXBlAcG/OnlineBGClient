import { expect, it } from "vitest";
import { GameEngine } from "../src/domain/engine";
import {
  handHighlights,
  seatOrder,
  tableUpdate,
} from "../src/client/uno/uno-feedback";
import { teamRoster } from "../src/client/uno/UnoTeamPanel";

function table() {
  const state = new GameEngine().create("uno", 4, "feedback");
  if (state.kind !== "uno") throw new Error("wrong game");
  const view = state.view;
  view.isStart = true;
  view.lastOpInfo.playerId = 1;
  return view;
}
const names = ["自己", "青竹", "流星", "云雀"];

it("把自己放在下方，换向时座位不动，旁观者能看到全部座位", () => {
  expect(seatOrder(4, 2)).toEqual([3, 0, 1]);
  expect(seatOrder(4, -1)).toEqual([0, 1, 2, 3]);
});
it("按桌面最新牌和方向报出换向、选色和抢牌", () => {
  const view = table();
  view.lastOpInfo.opType = 1;
  view.currentNumber = 12;
  view.currentD = false;
  expect(tableUpdate(view, undefined, names, 0)).toBe("青竹换向，改为逆时针");
  view.currentNumber = 15;
  view.currentColor = 3;
  expect(tableUpdate(view, undefined, names, 1)).toBe("你打出 +4，指定蓝色");
  view.lastOpInfo.opType = 2;
  view.currentNumber = 8;
  expect(tableUpdate(view, undefined, names, 0)).toBe("青竹抢出 8");
});
it("只按可见张数显示别人摸牌，断开后不猜测摸牌数", () => {
  const view = table();
  const before = structuredClone(view);
  view.lastOpInfo.opType = 3;
  view.lastOpInfo.opCard = 57;
  view.playerCards[1].push(-1, -1, -1, -1);
  expect(tableUpdate(view, before, names, 0)).toBe("青竹摸了 4 张");
  expect(tableUpdate(view, undefined, names, 0)).toBe("");
});

it("2 到 8 人时座位顺序完整且旁观者能看到全部玩家", () => {
  expect(seatOrder(2, 0)).toEqual([1]);
  expect(seatOrder(8, 6)).toEqual([7, 0, 1, 2, 3, 4, 5]);
  expect(seatOrder(8, -1)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
});

it("组队面板按队伍归组，标出自己、队友和已出完状态", () => {
  const view = table();
  view.teamMode = true;
  view.teams = [0, 1, 0, 1];
  view.playerCards[0].splice(0, view.playerCards[0].length, 1, 2);
  view.playerCards[1].splice(0, view.playerCards[1].length, 3);
  view.playerCards[2].splice(0, view.playerCards[2].length, 4, 5, 6, 7);
  view.playerCards[3].splice(0, view.playerCards[3].length, 8, 9);
  view.playerFinish[3] = 2;
  const roster = teamRoster(
    view,
    names.map((name) => ({ name })),
    0,
  );
  expect(roster.map((team) => team.label)).toEqual(["红队", "蓝队"]);
  expect(roster.map((team) => team.self)).toEqual([true, false]);
  expect(
    roster[0].members.map((member) => [
      member.name,
      member.count,
      member.finished,
      member.self,
      member.mate,
    ]),
  ).toEqual([
    ["自己", 2, false, true, false],
    ["流星", 4, false, false, true],
  ]);
  expect(
    roster[1].members.map((member) => [
      member.name,
      member.count,
      member.finished,
      member.mate,
    ]),
  ).toEqual([
    ["青竹", 1, false, false],
    ["云雀", 2, true, false],
  ]);
});

it("长中文昵称在组队数据中保持完整，由样式做单行省略", () => {
  const view = table();
  view.teamMode = true;
  view.teams = [0, 0, 1, 1];
  const long = [
    "这是一个非常非常长的中文昵称甲",
    "另一个同样很长的中文昵称乙",
    "丙",
    "丁",
  ];
  const roster = teamRoster(
    view,
    long.map((name) => ({ name })),
    2,
  );
  expect(roster[0].members.map((member) => member.name)).toEqual(
    long.slice(0, 2),
  );
  expect(roster[0].members.map((member) => member.actor)).toEqual([0, 1]);
  expect(roster[1].members.map((member) => member.self)).toEqual([true, false]);
  expect(roster[1].members.map((member) => member.mate)).toEqual([false, true]);
});

it("连号快照只高亮刚摸到的牌，出牌后清理", () => {
  const base = table();
  base.waitFor = 1;
  const previous = structuredClone(base);
  const drawn = structuredClone(base);
  drawn.playerCards[0] = [...drawn.playerCards[0], 999];
  const found = handHighlights({
    previous: { view: previous, version: 2, actor: 0 },
    view: drawn,
    version: 3,
    actor: 0,
  });
  expect(found.recent).toEqual([999]);
  expect(found.beneath).toBeUndefined();

  const played = structuredClone(drawn);
  played.playerCards[0] = played.playerCards[0].slice(1);
  played.topCard = 999;
  const cleared = handHighlights({
    previous: { view: drawn, version: 3, actor: 0 },
    view: played,
    version: 4,
    actor: 0,
  });
  expect(cleared.recent).toEqual([]);
  expect(cleared.beneath).toBe(drawn.topCard);
});

it("别人行动时保留刚摸到牌的高亮，直到自己再次行动", () => {
  const base = table();
  base.waitFor = 1;
  const previous = structuredClone(base);
  const other = structuredClone(base);
  other.playerCards[1].push(999);
  other.topCard = 999;
  const kept = handHighlights({
    previous: { view: previous, version: 2, actor: 0 },
    view: other,
    version: 3,
    actor: 0,
  });
  expect(kept.recent).toBeUndefined();
  expect(kept.beneath).toBe(base.topCard);
});

it("局面跳转清空新牌和上手牌提示", () => {
  const base = table();
  const previous = structuredClone(base);
  const jumped = structuredClone(base);
  jumped.playerCards[0].push(999);
  jumped.topCard = 999;
  expect(
    handHighlights({
      previous: { view: previous, version: 2, actor: 0 },
      view: jumped,
      version: 9,
      actor: 0,
    }),
  ).toEqual({ recent: [], beneath: undefined });
});

it("回放逐步前进时不显示新牌和上手牌提示", () => {
  const base = table();
  const previous = structuredClone(base);
  const replayed = structuredClone(base);
  replayed.playerCards[0].push(999);
  replayed.topCard = 999;
  expect(
    handHighlights({
      previous: { view: previous, version: 2, actor: 0 },
      view: replayed,
      version: 3,
      actor: 0,
      replay: true,
    }),
  ).toEqual({ recent: [], beneath: undefined });
});

it("旁观、结束和换座位时清空新牌提示", () => {
  const base = table();
  const previous = structuredClone(base);
  expect(
    handHighlights({
      previous: { view: previous, version: 2, actor: -1 },
      view: base,
      version: 3,
      actor: -1,
    }).recent,
  ).toEqual([]);
  expect(
    handHighlights({
      previous: { view: previous, version: 2, actor: 0 },
      view: base,
      version: 3,
      actor: 0,
      finished: true,
    }).recent,
  ).toEqual([]);
  expect(
    handHighlights({
      previous: { view: previous, version: 2, actor: 1 },
      view: base,
      version: 3,
      actor: 0,
    }).recent,
  ).toEqual([]);
});

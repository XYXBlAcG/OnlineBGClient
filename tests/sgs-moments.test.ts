import { expect, it } from "vitest";
import { createDraftRoom } from "../src/client/dev/sgs-draft-room";
import {
  identity,
  outcome,
  publicSkills,
  revealedSeats,
} from "../src/client/dev/sgs-moments";

const { state } = createDraftRoom(5).snapshot;
if (state?.kind !== "sgs") throw new Error("应当创建五人身份局");
const playing = {
  ...state.view,
  hero: [8, 14, 6, 9, 15],
  alivePlayerIds: [0, 1, 2, 3, 4],
  playerBlood: [4, 3, 3, 4, 4],
  stage: 0,
};
const finished = {
  ...playing,
  stage: 3,
  alivePlayerIds: [2, 3, 4],
  roles: [2, 1, 1, 0, 3],
  winners: [1, 2],
};

it("等待救援和身份未公开时不揭晓，出局后只揭晓一次", () => {
  const dying = { ...playing, playerBlood: [4, 0, 3, 4, 4] };
  const out = { ...dying, alivePlayerIds: [0, 2, 3, 4] };
  const shown = { ...out, roles: [2, 1, -1, -1, -1] };
  expect(identity(-1)).toBeUndefined();
  expect(revealedSeats(playing, dying)).toEqual([]);
  expect(revealedSeats(dying, out)).toEqual([]);
  expect(revealedSeats(dying, shown)).toEqual([1]);
  expect(revealedSeats(shown, shown)).toEqual([]);
  expect(revealedSeats(dying, finished)).toEqual([]);
});

it("从公开技能归属识别遗计和天妒，忽略无关的移牌", () => {
  const base = { ...playing, heroSkills: [[22], [], [18, 19], [], []] };
  const transfer = {
    cardId: 40,
    fromPlayerPos: 3,
    toPlayerPos: 1,
    isBack: 1,
    skills: [19],
  };
  expect([
    ...publicSkills({
      ...base,
      showCards: [transfer, { ...transfer, cardId: 60 }],
    }),
  ]).toEqual([[2, "遗计"]]);
  expect([
    ...publicSkills({
      ...base,
      showCards: [{ cardId: 32, toPlayerPos: 3, skills: [18] }],
    }),
  ]).toEqual([[2, "天妒"]]);
  expect(
    publicSkills({
      ...base,
      showCards: [
        { ...transfer, fromPlayerPos: 2 },
        { cardId: 60, toPlayerPos: 3 },
      ],
    }).size,
  ).toBe(0);
});

it("只在终局展示结果，出局者可以胜利，存活者也可以战败", () => {
  expect(outcome({ ...playing, winners: [1, 2] }, 0)).toBeNull();
  const result = outcome(finished, 1);
  expect(result?.title).toBe("胜利");
  expect(result?.summary).toBe("反贼方获胜");
  expect(result?.rows[1]).toMatchObject({
    name: "黄月英",
    alive: false,
    won: true,
  });
  expect(result?.rows[3]).toMatchObject({
    role: "忠臣",
    alive: true,
    won: false,
  });
  expect(outcome(finished, 3)?.title).toBe("战败");
});

it("区分主忠方、内奸、双人获胜武将和平局", () => {
  expect(outcome({ ...finished, winners: [0, 3] }, 0)?.summary).toBe(
    "主忠方获胜",
  );
  expect(outcome({ ...finished, winners: [4] }, 4)?.summary).toBe("内奸获胜");
  expect(
    outcome({ ...finished, hero: [22, 6], roles: [0, 1], winners: [1] }, 0)
      ?.summary,
  ).toBe("郭嘉获胜");
  expect(outcome({ ...finished, winners: [] }, 0)?.title).toBe("平局");
});

it("旁观和回放绝不显示战败，无座位也不猜测胜负", () => {
  const spectator = outcome(finished, -1);
  expect(spectator?.title).toBe("对局结束");
  expect(spectator?.won).toBeUndefined();
  expect(spectator?.summary).toBe("反贼方获胜");
  expect(outcome(finished, 99)?.title).toBe("对局结束");
});

it("身份未知时不按人数猜测阵营或身份", () => {
  const hidden = {
    ...finished,
    hero: [8, 14, 6, 9, 15, 8, 14, 6],
    roles: [-1, -1, -1, -1, -1, -1, -1, -1],
    alivePlayerIds: [0, 1, 2, 3, 4, 5, 6, 7],
    winners: [0, 1],
  };
  const result = outcome(hidden, 0);
  expect(result?.title).toBe("胜利");
  expect(result?.summary).toBe("本局结束");
  expect(result?.rows.every((row) => row.role === undefined)).toBe(true);
  // A real participant still loses, but a spectator of the same data does not.
  expect(outcome(hidden, 2)?.title).toBe("战败");
  expect(outcome({ ...hidden, winners: [] }, 2)?.title).toBe("平局");
});

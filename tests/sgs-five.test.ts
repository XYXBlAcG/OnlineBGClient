import { expect, it } from "vitest";
import { createDraftRoom } from "../src/client/dev/sgs-draft-room";

const HERO_IDS = [8, 2, 1, 22, 5];

it("五人对局沿用 audit-7，初始投影只暴露本人的主公身份", () => {
  const { room, token, choices } = createDraftRoom(5);
  expect(choices.map((hero) => hero.id)).toEqual(HERO_IDS);

  const { seats, state } = room.snapshot(token);
  expect(seats).toHaveLength(5);
  if (state?.kind !== "sgs") throw new Error("预期为 sgs 对局");
  expect(state.view.roles).toEqual([2, -1, -1, -1, -1]);
});

it.each(HERO_IDS)(
  "五人对局选择武将 %i 后，只公开自己的武将并等待 AI",
  (heroId) => {
    const { room, token, choices, choose } = createDraftRoom(5);
    const choice = choices.find((hero) => hero.id === heroId);

    choose({ type: "sgs-hero", hero: heroId });

    const { actor, state } = room.snapshot(token);
    if (state?.kind !== "sgs") throw new Error("预期为 sgs 对局");
    expect(state.view.hero[actor]).toBe(heroId);
    expect(choice?.health).toBe(state.view.playerBlood[actor]);
    expect(state.view.roles).toEqual([2, -1, -1, -1, -1]);
    expect(room.aiRequest()).toBeTruthy();
  },
);

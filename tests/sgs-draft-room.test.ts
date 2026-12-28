import { expect, it } from "vitest";
import { createDraftRoom } from "../src/client/dev/sgs-draft-room";

it.each(["刘备", "司马懿", "曹操", "华佗"])(
  "从固定的选将桌以%s进入练习",
  (name) => {
    const { choices, room, token, choose } = createDraftRoom();
    expect(choices.map((hero) => hero.id)).toEqual([8, 2, 1, 22]);
    const hero = choices.find((item) => item.name === name)!;
    choose({ type: "sgs-hero", hero: hero.id });
    const { state, actor } = room.snapshot(token);
    expect(state?.kind === "sgs" && state.view.hero[actor]).toBe(hero.id);
    expect(room.aiRequest()?.actor).toBe(1);
  },
);

it("拒绝候选之外的武将，不改变选将状态", () => {
  const { room, snapshot, choose } = createDraftRoom();
  expect(() => choose({ type: "sgs-hero", hero: 23 })).toThrow();
  expect(room.version).toBe(snapshot.version);
});

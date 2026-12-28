import { expect, it } from "vitest";
import { narrate, promptFor, replyFor } from "../src/client/dev/sgs-narration";

it("先报出手者与目标，出闪时由回应者接过叙述", () => {
  expect(narrate("刘备", 0, "黄月英")).toBe("刘备向黄月英挥出【杀】");
  expect(narrate("黄月英", 3, "")).toBe("黄月英打出【闪】，侧身避锋");
  expect(narrate("刘备", 0, "")).toBe("刘备打出【杀】");
  expect(narrate("郭嘉", 1, "华佗")).not.toMatch(/受伤|命中/);
  expect(narrate("郭嘉", 13, "")).toContain("出杀应对");
  expect(narrate("郭嘉", 14, "")).toContain("出闪应对");
});
it("只替换已知提示，保留多目标和技能的原始说明", () => {
  const names = ["刘备", "黄月英"];
  expect(promptFor("选1人", names, "黄月英")).toContain("已选黄月英");
  expect(promptFor("玩家2出闪或不出", names)).toContain("黄月英");
  expect(promptFor("玩家3出牌", names)).toBeUndefined();
  expect(promptFor("选2人", names)).toBeUndefined();
  expect(promptFor("请发动技能", names)).toBeUndefined();
});

const reply = {
  hero: [8, 14, 6],
  dcdType: 10,
  dcdPlayerId: 0,
  eventStack: [{ eventType: 7, playerPos: 3, targetPlayerPos: 1 }],
};
it("决斗中用应战者定位对手，没牌时不再让玩家选杀", () => {
  expect(replyFor(reply, 0, false)?.text).toBe("郭嘉叫阵，打出【杀】应战");
  expect(replyFor(reply, 0, true)?.text).toContain("无杀可出");
  const counter = { ...reply, dcdPlayerId: 2 };
  expect(replyFor(counter, 2, false)?.text).toContain("刘备叫阵");
  expect(replyFor(counter, 0, true)?.text).toBe("静候郭嘉出杀应战");
});
it("南蛮、万箭、借刀与求桃的回应保留各自的目标和代价", () => {
  const event = reply.eventStack[0];
  const forPhase = (dcdType: number) =>
    replyFor(
      { ...reply, dcdType, eventStack: [{ ...event, damagedPlayerPos: 2 }] },
      0,
      false,
    );
  expect(forPhase(8)?.text).toContain("南蛮压境");
  expect(forPhase(7)?.text).toContain("【闪】");
  expect(forPhase(9)?.text).toBe("对黄月英出杀，否则交出武器");
  expect(forPhase(3)?.text).toContain("郭嘉濒死");
  expect(forPhase(-1)).toBeUndefined();
  expect(
    replyFor(
      { ...reply, dcdType: 5, eventStack: [{ ...event, skillWuShuang: 1 }] },
      0,
      false,
    )?.text,
  ).toContain("两张【闪】");
});

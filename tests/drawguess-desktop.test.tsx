import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DesktopDrawing } from "../src/client/drawguess/DesktopDrawing";
import { DrawGameRules } from "../src/domain/drawguess/game-rules";
import type { GameSnapshot } from "../src/client/OriginalGame";

const rules = new DrawGameRules(() => 0);
const start = rules.create(3, false, {
  drawguess: {
    wordSource: "custom",
    words: ["热气球", "自行车", "积木"].map((word) => ({
      word,
      aliases: [],
      category: "物件",
    })),
  },
});
const render = (state: typeof start, actor: number, replay = false) => {
  const projected = rules.project(state, actor);
  if (projected.mode !== "classic") throw Error("classic");
  const snapshot: GameSnapshot = {
    state: projected,
    actor,
    version: 1,
    kind: "drawguess",
    room: "test",
    canManage: actor === 0,
    finished: rules.finished(state),
    seats: ["甲", "乙", "丙"].map((name) => ({
      id: name,
      name,
      ready: true,
      online: true,
      difficulty: null,
    })),
  };
  return renderToStaticMarkup(
    <DesktopDrawing
      snapshot={snapshot}
      view={projected.view}
      pending={false}
      replay={replay}
      act={() => {}}
    />,
  );
};
it("揭晓前猜词者只看提示，旁观和回放都不能提交", () => {
  expect(render(start, 1)).not.toContain("热气球");
  expect(render(start, 1)).toContain("输入猜词");
  expect(render(start, -1)).not.toContain("输入猜词");
  expect(render(start, 1, true)).not.toContain("输入猜词");
});
it("猜中后退出输入状态，全员猜中后画手可以进入下一轮", () => {
  const answer = { type: "draw-guess", round: 0, text: "热气球" } as const;
  const first = rules.apply(start, 1, answer);
  expect(render(first, 1)).not.toContain("输入猜词");
  expect(render(first, 2)).toContain("首个猜中 +3");
  const reveal = rules.apply(first, 2, answer);
  expect(render(reveal, 1)).toContain("热气球");
  expect(render(reveal, 1)).not.toContain("下一轮");
  expect(render(reveal, 0)).toContain("下一轮");
});

import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { foeArt } from "../src/client/expedition/foe-art";
import { ruinsPortrait } from "../src/client/expedition/ProfessionArt";
import type { Creature } from "../src/domain/expedition/extra-creatures";
import { creatures } from "../src/domain/expedition/world";

it("每个远征敌人、可拆部件与召唤物均有本地战斗立绘", () => {
  const names = new Set(["高塔幼体", "裂隙幼体", "屏障机关"]);
  for (const enemy of Object.values(creatures) as Creature[]) {
    names.add(enemy.name);
    enemy.parts?.forEach((part) => names.add(part.name));
    enemy.summons?.forEach((rule) => names.add(rule.template.name));
  }
  for (const name of names) {
    const path = ruinsPortrait(name) ?? foeArt(name);
    expect(path, name).toBeTruthy();
    expect(existsSync("public" + path), name).toBe(true);
  }
});

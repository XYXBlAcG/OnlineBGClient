import { describe, expect, it } from "vitest";
import type { GameSnapshot } from "../src/client/OriginalGame";
import { draftModel, draftSeat, isDraft } from "../src/client/sgs/hero-draft";
import { HeroGuides } from "../src/domain/hero-guide";
import { Room } from "../src/domain/room";

const guides = new HeroGuides();

interface Entry {
  token: string;
  snapshot: GameSnapshot;
}

function setup(humans: number, team = false) {
  const room = new Room(`hero-draft-${humans}-${team}`, {
    kind: "sgs",
    humans,
    ai: [],
    team,
    training: false,
  });
  const tokens = Array.from({ length: humans }, (_, index) =>
    room.claim(`player-${index}`),
  );
  room.seats.forEach((seat) => {
    seat.ready = true;
  });
  room.start(tokens[0]);
  return { room, tokens };
}

function entries(room: Room, tokens: string[]): Entry[] {
  return tokens.map((token) => ({ token, snapshot: room.snapshot(token) }));
}

function sgsView(snapshot: GameSnapshot) {
  if (!snapshot.state || snapshot.state.kind !== "sgs")
    throw new Error("预期为 sgs 对局");
  return snapshot.state.view;
}

function heroActions(entry: Entry) {
  return (entry.snapshot.candidates ?? []).filter(
    (candidate) => candidate.action.type === "sgs-hero",
  );
}

function lordEntry(list: Entry[]): Entry {
  const lord = list.find((entry) => heroActions(entry).length > 0);
  if (!lord) throw new Error("没有处于主公选将阶段的玩家");
  return lord;
}

describe("draftModel", () => {
  it("双人对局同时选将，不增加主公体力", () => {
    const { room, tokens } = setup(2);
    for (const { snapshot, token } of entries(room, tokens)) {
      const model = draftModel(snapshot);
      expect(model.title).toBe("选择武将");
      expect(model.choices).toHaveLength(4);
      const { action, hero } = model.choices[0];
      expect(hero.health).toBe(guides.get(hero.id).health);
      room.act(token, "pick-" + snapshot.actor, room.version, action);
      expect(sgsView(room.snapshot(token)).playerBlood[snapshot.actor]).toBe(
        hero.health,
      );
    }
  });

  it.each([3, 4, 5, 6, 7, 8])(
    "%i 人真实投影：主公候选保留原动作并按主公体力展示",
    (humans) => {
      const { room, tokens } = setup(humans);
      const list = entries(room, tokens);
      const lord = lordEntry(list);
      const model = draftModel(lord.snapshot);

      expect(model.title).toBe("主公选将");
      expect(model.status).toContain("身份：主公");
      expect(model.chosen).toBeUndefined();
      expect(model.choices).toHaveLength(heroActions(lord).length);

      for (const [index, choice] of model.choices.entries()) {
        const candidate = heroActions(lord)[index];
        if (!candidate || candidate.action.type !== "sgs-hero")
          throw new Error("候选不是选将动作");
        expect(choice.action).toBe(candidate.action);
        expect(choice.hero.id).toBe(candidate.action.hero);
        expect(choice.hero.health).toBe(
          guides.get(candidate.action.hero).health + 1,
        );
      }

      for (const other of list.filter((entry) => entry !== lord)) {
        const waiting = draftModel(other.snapshot);
        expect(waiting.title).toBe("主公选将");
        expect(waiting.choices).toEqual([]);
        expect(waiting.chosen).toBeUndefined();
        expect(waiting.status).toContain("等待主公");
        expect(waiting.status).toMatch(/忠臣|反贼|内奸/);
      }
    },
  );

  it("主公确认后，本人显示已选体力，其他人只看到选将进度", () => {
    const { room, tokens } = setup(5);
    const list = entries(room, tokens);
    const lord = lordEntry(list);
    const candidate = heroActions(lord)[0];
    if (!candidate || candidate.action.type !== "sgs-hero")
      throw new Error("没有主公候选");
    const action = candidate.action;

    room.act(lord.token, "pick", room.version, action);

    const confirmed = room.snapshot(lord.token);
    const confirmedModel = draftModel(confirmed);
    expect(confirmedModel.title).toBe("选择武将");
    expect(confirmedModel.chosen?.id).toBe(action.hero);
    expect(confirmedModel.chosen?.health).toBe(
      sgsView(confirmed).playerBlood[confirmed.actor],
    );
    expect(confirmedModel.status).toContain("已确认");
    expect(confirmedModel.status).toContain("等待");

    const other = list.find((entry) => entry !== lord);
    if (!other) throw new Error("缺少其他真人玩家");
    const otherSnapshot = room.snapshot(other.token);
    const otherView = sgsView(otherSnapshot);
    const otherModel = draftModel(otherSnapshot);
    expect(
      draftSeat(otherView, otherSnapshot.actor, confirmed.actor).name,
    ).toBe(guides.get(action.hero).name);

    expect(otherModel.title).toBe("选择武将");
    expect(otherModel.choices.length).toBeGreaterThan(0);
    expect(otherModel.status).toMatch(/忠臣|反贼|内奸/);
    expect(otherView.hero[otherSnapshot.actor]).toBe(0);
    expect(otherModel.chosen).toBeUndefined();
    expect(
      otherModel.choices.some((choice) => choice.hero.id === action.hero),
    ).toBe(false);

    for (const [index, choice] of otherModel.choices.entries()) {
      const entry = heroActions({
        token: other.token,
        snapshot: otherSnapshot,
      })[index];
      if (!entry || entry.action.type !== "sgs-hero")
        throw new Error("候选不是选将动作");
      expect(choice.action).toBe(entry.action);
      expect(choice.hero.health).toBe(guides.get(choice.hero.id).health);
    }
  });

  it("八人组队时同队候选随队友选将减少且保留原动作", () => {
    const { room, tokens } = setup(8, true);
    const list = entries(room, tokens);
    const lord = lordEntry(list);
    const lordCandidate = heroActions(lord)[0];
    if (!lordCandidate || lordCandidate.action.type !== "sgs-hero")
      throw new Error("没有主公候选");

    room.act(lord.token, "pick", room.version, lordCandidate.action);

    const active = list
      .filter((entry) => entry !== lord)
      .map((entry) => ({
        token: entry.token,
        snapshot: room.snapshot(entry.token),
      }))
      .filter((entry) => heroActions(entry).length > 0);
    const ids = (entry: Entry) =>
      heroActions(entry)
        .map((candidate) =>
          candidate.action.type === "sgs-hero" ? candidate.action.hero : -1,
        )
        .sort((a, b) => a - b)
        .join(",");

    let pair: [Entry, Entry] | undefined;
    for (let first = 0; first < active.length && !pair; first++)
      for (let second = first + 1; second < active.length; second++)
        if (ids(active[first]) === ids(active[second])) {
          pair = [active[first], active[second]];
          break;
        }
    if (!pair) throw new Error("没有找到同队的两名真人玩家");

    const [first, second] = pair;
    const before = heroActions(second).map((candidate) =>
      candidate.action.type === "sgs-hero" ? candidate.action.hero : -1,
    );
    const choice = heroActions(first)[0];
    if (!choice || choice.action.type !== "sgs-hero")
      throw new Error("没有同队候选");

    room.act(first.token, "mate", room.version, choice.action);

    const after = room.snapshot(second.token);
    const model = draftModel(after);
    const afterIds = model.choices.map((item) => item.hero.id);
    expect(afterIds).not.toContain(choice.action.hero);
    expect(afterIds).toHaveLength(before.length - 1);
    expect(model.chosen).toBeUndefined();
    expect(model.status).toContain("队友");
    const view = sgsView(after);
    const seat = first.snapshot.actor;
    expect(draftSeat(view, after.actor, seat).name).toBe(
      guides.get(choice.action.hero).name,
    );
    expect(draftSeat(view, -2, seat).name).toBeUndefined();
    const enemy = view.roles.findIndex((role) => role !== view.roles[seat]);
    expect(draftSeat(view, enemy, seat).name).toBeUndefined();

    for (const [index, item] of model.choices.entries()) {
      const candidate = heroActions({
        token: second.token,
        snapshot: after,
      })[index];
      if (!candidate || candidate.action.type !== "sgs-hero")
        throw new Error("候选不是选将动作");
      expect(item.action).toBe(candidate.action);
    }
  });

  it("旁观者不展示任何私人候选或已选武将", () => {
    const { room, tokens } = setup(5);
    const lord = lordEntry(entries(room, tokens));
    const spectator = room.snapshot(room.watch("旁观者"));
    const model = draftModel(spectator);

    expect(model.title).toBe("主公选将");
    expect(model.status).toContain("旁观");
    expect(model.status).toContain("等待主公");
    expect(model.choices).toEqual([]);
    expect(model.chosen).toBeUndefined();
    expect(heroActions(lord).length).toBeGreaterThan(0);
  });
});

it.each([2, 3, 4, 5, 6, 7, 8])(
  "%i 人组队逐席确认，战斗开始后不再渲染选将",
  (n) => {
    const { room, tokens } = setup(n, true);
    for (const [i, token] of tokens.entries()) {
      const snap = room.snapshot(token);
      expect(isDraft(snap)).toBe(true);
      const model = draftModel(snap);
      const pick = model.choices.at(-1)!;
      expect(pick.action).toBe(snap.candidates.at(-1)?.action);
      room.act(token, "pick-" + i, snap.version, pick.action);
      const view = sgsView(room.snapshot(token));
      expect(view.hero[i]).toBe(pick.hero.id);
      expect(view.playerBlood[i]).toBe(pick.hero.health);
    }
    expect(isDraft(room.snapshot(tokens[0]))).toBe(false);
  },
);

import type { MahjongView } from "../src/domain/mahjong/types";
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi, onTestFinished } from "vitest";
import { Room } from "../src/domain/room";
import { SichuanTable } from "../src/client/mahjong/SichuanTable";

it("同名牌中只标记刚摸到的一张，仍须先出缺门，选中只对照公開牌", () => {
  const room = new Room(
    "table",
    { kind: "scmj", humans: 4, ai: [], team: false, training: false },
    "table",
  );
  const users = [0, 1, 2, 3].map((n) => room.claim("玩家" + n));
  room.seats.forEach((s) => (s.ready = true));
  room.start(users[0]);
  const snapshot = room.snapshot(users[0]);
  if (snapshot.state?.kind !== "scmj") throw Error("mahjong");
  const v = snapshot.state.view;
  v.turn = 0;
  v.phase = "play";
  v.hands[0] = [0, 1, 45, 44];
  v.lacks[0] = 0;
  v.rivers[1] = [2, 9];
  v.lastDraw = { actor: 0, tile: 45, kong: false };
  v.events = [{ type: "draw", actor: 0, tiles: [45] }];
  const submit = vi.fn();
  let table!: ReactTestRenderer;
  act(() => {
    table = create(
      <SichuanTable
        snapshot={snapshot}
        act={submit}
        replay={false}
        avatar={{ snapshot, replay: false }}
      />,
    );
  });
  const tile = (id: number) =>
    table.root.findByProps({ "data-motion-key": "scmj-tile-" + id });
  const confirm = () =>
    table.root.findByProps({ "data-guide-target": "scmj.discard" });
  expect(tile(45).props["aria-label"]).toContain("刚摸到");
  const hand = table.root.findByProps({ "data-guide-target": "scmj.hand" });
  expect(
    hand.findAllByType("button").map((button) => button.props["data-tile"]),
  ).toEqual([0, 1, 44, 45]);
  expect(v.hands[0]).toEqual([0, 1, 45, 44]);
  expect(tile(45).props.disabled).toBe(true);
  expect(tile(44).props["data-fresh"]).toBeUndefined();
  act(() => tile(0).props.onClick());
  expect(tile(2).props["data-same"]).toBe(true);
  expect(tile(9).props["data-same"]).toBeUndefined();
  expect(
    table.root.findByProps({ className: "scmj-hand-hint" }).children.join(""),
  ).toBe("桌上已有 1 张一万");
  expect(confirm().children).toEqual(["打出一万"]);
  act(() => tile(0).props.onClick());
  expect(confirm().props.disabled).toBe(true);
  expect(tile(2).props["data-same"]).toBeUndefined();
  expect(submit).not.toHaveBeenCalled();
  const pending = structuredClone(snapshot);
  if (pending.state?.kind !== "scmj") throw Error("mahjong");
  const view = pending.state.view;
  view.phase = "response";
  view.pending = { actor: 1, tile: 46, afterKong: false, rob: false };
  view.responses = [null, "pass", "pass", "pass"];
  act(() =>
    table.update(
      <SichuanTable
        snapshot={pending}
        act={submit}
        replay={false}
        avatar={{ snapshot: pending, replay: false }}
      />,
    ),
  );
  expect(tile(44).props["data-match"]).toBe(true);
  expect(tile(45).props["data-match"]).toBe(true);
  expect(tile(0).props["data-match"]).toBeUndefined();
  expect(tile(45).props["data-fresh"]).toBeUndefined();
  expect(submit).not.toHaveBeenCalled();
  act(() => table.unmount());
});

function publicFrame() {
  const room = new Room(
    "feedback",
    { kind: "scmj", humans: 4, ai: [], team: false, training: false },
    "feedback",
  );
  const users = ["小南", "青竹", "流星", "云雀"].map((name) =>
    room.claim(name),
  );
  room.seats.forEach((s) => (s.ready = true));
  room.start(users[0]);
  const snapshot = room.snapshot(users[0]);
  if (snapshot.state?.kind !== "scmj") throw Error("mahjong");
  const view = snapshot.state.view;
  view.phase = "play";
  view.turn = 2;
  let table: ReactTestRenderer | undefined;
  onTestFinished(() => {
    act(() => table?.unmount());
  });
  const render = (events: MahjongView["events"]) => {
    view.events = events;
    const frame = structuredClone(snapshot);
    const element = (
      <SichuanTable
        snapshot={frame}
        act={() => {}}
        replay={false}
        motion="reduced"
        avatar={{ snapshot: frame, replay: false }}
      />
    );
    act(() => {
      if (table) table.update(element);
      else table = create(element);
    });
    const root = table!.root;
    return {
      root,
      recent: root.findAllByProps({ className: "scmj-recent" })[0]?.children[0],
      seat: (id: number) => root.findByProps({ "data-seat": id }).props,
    };
  };
  return { snapshot, view, render };
}

it("没人响应时，署名跟出牌者走，轮次跟摸牌者走", () => {
  const { view, render } = publicFrame();
  view.rivers[1] = [56];
  const { recent, seat, root } = render([
    { type: "discard", actor: 1, tiles: [56] },
    { type: "draw", actor: 2, tiles: [-1] },
  ]);
  expect(recent).toBe("青竹打出六筒");
  expect(seat(1)).toMatchObject({ "data-play": "discard", "data-turn": false });
  expect(seat(2)["data-turn"]).toBe(true);
  expect(
    root.findByProps({ className: "scmj-river-tile is-last" }).props[
      "aria-label"
    ],
  ).toBe("六筒");
});

it("过牌后保留来源，跳到另一帧时清除旧提示", () => {
  const { view, snapshot, render } = publicFrame();
  view.phase = "response";
  view.pending = { actor: 1, tile: 56, afterKong: false, rob: false };
  view.rivers[1] = [56];
  render([]);
  snapshot.version++;
  view.phase = "play";
  view.pending = null;
  const draw: MahjongView["events"] = [{ type: "draw", actor: 2, tiles: [-1] }];
  expect(render(draw).recent).toBe("青竹打出六筒");
  snapshot.version += 4;
  expect(render(draw).recent).toBeUndefined();
});

it("碰杠标明来牌，暗杠不透露牌名，补牌不覆盖杠牌提示", () => {
  const { view, render } = publicFrame();
  const draw: MahjongView["events"][number] = {
    type: "draw",
    actor: 2,
    tiles: [-1],
  };
  expect(
    render([{ type: "pong", actor: 2, from: 1, tiles: [56] }]).recent,
  ).toBe("流星碰了青竹的六筒");
  const kong = { type: "kong" as const, actor: 2, from: 1, tiles: [56] };
  expect(render([kong, draw]).recent).toBe("流星杠了青竹的六筒");
  view.melds[2] = [{ type: "added", tiles: [56, 57, 58, 59], from: 1 }];
  expect(render([{ ...kong, from: 2, tiles: [59] }, draw]).recent).toBe(
    "流星补杠六筒",
  );
  view.melds[2] = [{ type: "closed", tiles: [-1, -1, -1, -1], from: 2 }];
  const { recent, root } = render([{ ...kong, from: 2, tiles: [-1] }, draw]);
  expect(recent).toBe("流星暗杠");
  expect(
    root.findByProps({ className: "scmj-show-face" }).findAllByType("title"),
  ).toHaveLength(0);
});

it("区分自摸和点炮，一炮双响同时标记两家", () => {
  const { render } = publicFrame();
  const win = { type: "win" as const, actor: 1, from: 1, tiles: [68] };
  expect(render([win]).recent).toBe("青竹自摸九筒");
  expect(render([{ ...win, from: 2 }]).recent).toBe("青竹胡了流星的九筒");
  const { root, recent } = render([
    { ...win, from: 2 },
    { ...win, actor: 3, from: 2 },
  ]);
  expect(recent).toBe("流星打出九筒，一炮双响");
  expect(root.findAllByProps({ "data-play": "win" })).toHaveLength(2);
  expect(
    root.findByProps({ className: "scmj-brush" }).findByType("span").children,
  ).toEqual(["青竹、云雀"]);
});

it("抢杠胡的来源是补杠者", () => {
  const { render, view } = publicFrame();
  view.wins = [
    { player: 1, from: 2, tile: 68, labels: ["抢杠胡"], fan: 1, value: 2 },
  ];
  const { root, recent } = render([
    { type: "win", actor: 1, from: 2, tiles: [68] },
  ]);
  expect(recent).toBe("青竹抢杠胡九筒");
  expect(
    root.findByProps({ className: "scmj-brush" }).findByType("small").children,
  ).toEqual(["流星补杠"]);
});

function projectionFrame(id: string, seat = 0) {
  const room = new Room(
    id,
    { kind: "scmj", humans: 4, ai: [], team: false, training: false },
    id,
  );
  const users = ["小南", "青竹", "流星", "云雀"].map((name) =>
    room.claim(name),
  );
  room.seats.forEach((s) => (s.ready = true));
  room.start(users[0]);
  const snapshot = room.snapshot(seat < 0 ? room.watch("看客") : users[seat]);
  if (snapshot.state?.kind !== "scmj") throw Error("mahjong");
  return { snapshot, view: snapshot.state.view };
}

it("换到另一个有座位的视角时，底部手牌和四方牌河跟着旋转", () => {
  const { snapshot, view } = projectionFrame("projection", 2);
  view.phase = "play";
  view.turn = 1;
  view.pending = null;
  expect(snapshot.actor).toBe(2);
  let table!: ReactTestRenderer;
  onTestFinished(() => {
    act(() => table?.unmount());
  });
  act(() => {
    table = create(
      <SichuanTable
        snapshot={snapshot}
        act={() => {}}
        replay={false}
        motion="reduced"
        avatar={{ snapshot, replay: false }}
      />,
    );
  });
  const root = table.root;
  expect(root.findByProps({ "data-seat": 2 }).props.className).toContain(
    "scmj-south",
  );
  expect(root.findByProps({ "data-seat": 1 }).props.className).toContain(
    "scmj-west",
  );
  expect(root.findByProps({ "data-seat": 0 }).props.className).toContain(
    "scmj-north",
  );
  expect(
    root.findByProps({ className: "scmj-center" }).props["data-direction"],
  ).toBe("west");
  expect(
    root.findAllByProps({ "data-guide-target": "scmj.river" }),
  ).toHaveLength(4);
  expect(
    root
      .findByProps({ "data-guide-target": "scmj.hand" })
      .findAllByType("button")
      .map((button) => button.props["data-tile"]),
  ).toEqual(view.hands[2].map((tile) => (tile >= 0 ? tile : undefined)));
});

it("旁观者不以座位0为本人，不出现换牌定缺出牌或听牌指引", () => {
  const { snapshot, view } = projectionFrame("spectator", -2);
  expect(snapshot.actor).toBe(-2);
  view.phase = "exchange";
  view.turn = 0;
  view.pending = null;
  view.exchangeReady = [false, false, false, false];
  view.lacks = [0, -1, -1, -1];
  view.hands[0] = [0, 1, 2, 3, 4, 5];
  view.lastDraw = { actor: 0, tile: 0, kong: false };
  view.events = [{ type: "draw", actor: 0, tiles: [0] }];
  view.wins = [
    { player: 0, from: 1, tile: 60, labels: ["平胡"], fan: 0, value: 1 },
  ];
  let table!: ReactTestRenderer;
  onTestFinished(() => {
    act(() => table?.unmount());
  });
  act(() => {
    table = create(
      <SichuanTable
        snapshot={snapshot}
        act={() => {}}
        replay={false}
        motion="reduced"
        avatar={{ snapshot, replay: false }}
      />,
    );
  });
  const root = table.root;
  const center = root.findByProps({ className: "scmj-center" });
  expect(center.findAllByProps({ role: "status" })[0].children.join("")).toBe(
    "等待玩家换牌",
  );
  const buttons = root
    .findByProps({ "data-guide-target": "scmj.hand" })
    .findAllByType("button");
  expect(buttons).toHaveLength(6);
  expect(buttons.every((button) => button.props.disabled)).toBe(true);
  expect(
    buttons.some((button) =>
      String(button.props.className).includes("is-lack"),
    ),
  ).toBe(false);
  expect(
    buttons.some((button) =>
      String(button.props["aria-label"]).includes("刚摸到"),
    ),
  ).toBe(false);
  expect(root.findAllByProps({ className: "scmj-lack-mark" })).toHaveLength(0);
  expect(root.findAllByProps({ "data-fresh": true })).toHaveLength(0);
  expect(
    root.findAllByProps({ "data-guide-target": "scmj.exchange" }),
  ).toHaveLength(0);
  expect(
    root.findAllByProps({ "data-guide-target": "scmj.lack-option" }),
  ).toHaveLength(0);
  expect(
    root.findAllByProps({ "data-guide-target": "scmj.discard" }),
  ).toHaveLength(0);
  expect(root.findAllByProps({ className: "scmj-footer" })).toHaveLength(0);
  expect(
    root.findAllByProps({ "data-guide-target": "scmj.river" }),
  ).toHaveLength(4);
  expect(root.findByProps({ "data-seat": 0 }).props.className).toContain(
    "scmj-south",
  );
  const texts = root
    .findAllByType("span")
    .map((node) => node.children.join(""));
  expect(texts).toContain("观战中");
  expect(texts).not.toContain("你已胡牌，可以继续观战");
  const labels = root
    .findAllByType("button")
    .map((button) => button.children.join(""));
  expect(labels).toContain("牌桌规则");
  expect(labels).toContain("结算明细");
  expect(labels).not.toContain("托管");
});

it("有座位的只读回放和托管不显示自己的换牌操作", () => {
  const frame = projectionFrame("readonly", 0);
  frame.view.phase = "exchange";
  frame.view.turn = 0;
  frame.view.pending = null;
  frame.view.exchangeReady = [false, false, false, false];
  let table!: ReactTestRenderer;
  onTestFinished(() => {
    act(() => table?.unmount());
  });
  act(() => {
    table = create(
      <SichuanTable
        snapshot={frame.snapshot}
        act={() => {}}
        replay
        motion="reduced"
        avatar={{ snapshot: frame.snapshot, replay: true }}
      />,
    );
  });
  const center = () => table.root.findByProps({ className: "scmj-center" });
  expect(center().findAllByProps({ role: "status" })[0].children.join("")).toBe(
    "换牌中",
  );
  expect(
    table.root.findAllByProps({ "data-guide-target": "scmj.exchange" }),
  ).toHaveLength(0);
  expect(
    table.root
      .findByProps({ "data-guide-target": "scmj.hand" })
      .findAllByType("button")
      .every((button) => button.props.disabled),
  ).toBe(true);

  const auto = projectionFrame("autoplay", 0);
  auto.snapshot.seats[0].autoplay = true;
  auto.view.phase = "exchange";
  auto.view.turn = 0;
  auto.view.pending = null;
  auto.view.exchangeReady = [false, false, false, false];
  let autoTable!: ReactTestRenderer;
  onTestFinished(() => {
    act(() => autoTable?.unmount());
  });
  const autoElement = () => (
    <SichuanTable
      snapshot={auto.snapshot}
      act={() => {}}
      replay={false}
      motion="reduced"
      onAutoplay={() => {}}
      avatar={{ snapshot: auto.snapshot, replay: false }}
    />
  );
  act(() => {
    autoTable = create(autoElement());
  });
  expect(
    autoTable.root
      .findByProps({ className: "scmj-center" })
      .findAllByProps({ role: "status" })[0]
      .children.join(""),
  ).toBe("换牌中");
  expect(
    autoTable.root.findAllByProps({ "data-guide-target": "scmj.exchange" }),
  ).toHaveLength(0);
  expect(
    autoTable.root
      .findAllByType("button")
      .map((button) => button.children.join("")),
  ).toContain("取消托管");
  auto.view.phase = "play";
  auto.view.turn = 0;
  auto.view.pending = null;
  act(() => {
    autoTable.update(autoElement());
  });
  expect(
    autoTable.root
      .findByProps({ className: "scmj-center" })
      .findAllByProps({ role: "status" })[0]
      .children.join(""),
  ).toBe("托管出牌中");
});

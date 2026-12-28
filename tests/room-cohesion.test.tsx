import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Room } from "../src/domain/room";
import { heroNames } from "../src/domain/terms";
import { withoutClosedInvitation } from "../src/client/invitation";
import { playerCount } from "../src/client/lobby/player-count";
import { PregamePanel } from "../src/client/PregamePanel";
import { roomActivity } from "../src/client/room-activity";

function pair(kind: "sgs" | "uno" | "miner") {
  const room = new Room(
    "sample",
    {
      kind,
      humans: 2,
      ai: [],
      training: false,
      team: false,
    },
    "pick2",
  );
  const host = room.claim("甲");
  const guest = room.claim("青竹");
  room.setReady(host, true);
  return { room, host, guest };
}

it("区分房主和玩家的准备提示，保留游戏预览", () => {
  const { room, host, guest } = pair("miner");
  const render = (token: string) =>
    renderToStaticMarkup(
      <PregamePanel
        snapshot={room.snapshot(token)}
        starting={false}
        onStart={() => {}}
        onReady={() => {}}
        onSeatChange={() => {}}
      />,
    );
  expect(render(host)).toContain("等待其他玩家就绪");
  expect(render(guest)).toContain("确认席位后准备");
  room.setReady(guest, true);
  expect(render(guest)).toContain("等待房主开始");
  const ready = render(host);
  expect(ready).toContain('data-room-art="miner"');
  expect(ready).toContain("可以开始对局了");
  expect(ready).not.toContain("等待房主开始");
  expect(playerCount(4, 4)).toBe("4 人");
  expect(playerCount(2, 6)).toBe("2–6 人");
  room.start(host);
  expect(roomActivity(room.snapshot(host))).toBe("选择角色中");
  expect(roomActivity({ ...room.snapshot(host), minerPaused: true })).toBe(
    "已暂停",
  );
});

it("三国杀房间状态区分选将、行动、响应和结算", () => {
  const { room, host, guest } = pair("sgs");
  room.setReady(guest, true);
  room.start(host);
  const snapshot = room.snapshot(host);
  expect(roomActivity(snapshot)).toBe("选择武将中");
  if (snapshot.state?.kind !== "sgs") throw new Error("应为三国杀");
  const { view } = snapshot.state;
  view.stage = 0;
  view.hero[1] = heroNames.indexOf("吕蒙");
  view.whoseTurn = view.dcdPlayerId = 1;
  expect(roomActivity(snapshot)).toBe("轮到 青竹（吕蒙）");
  view.whoseTurn = 0;
  expect(roomActivity(snapshot)).toBe("等待 青竹（吕蒙） 响应");
  expect(roomActivity({ ...snapshot, resolving: true })).toBe(
    "等待无懈可击响应",
  );
  expect(roomActivity({ ...snapshot, paused: true })).toBe("已暂停");
  expect(roomActivity({ ...snapshot, finished: true })).toBe("对局结束");
});

it("UNO 两席与旁观者看到同一行动者", () => {
  const { room, host, guest } = pair("uno");
  room.setReady(guest, true);
  room.start(host);
  const watch = room.watch("旁观");
  for (const token of [host, guest, watch]) {
    const snapshot = room.snapshot(token);
    if (snapshot.state?.kind !== "uno") throw new Error("应为 UNO");
    snapshot.state.view.isStart = true;
    snapshot.state.view.waitFor = 1;
    expect(roomActivity(snapshot)).toBe("轮到 青竹");
  }
});

it("关房仅移除对应邀请信息，不影响其他房间和原生窗口参数", () => {
  const href =
    "https://example.org/play?native-room=1&room=abc&name=guest&service=https%3A%2F%2Fexample.org&spectator=1#test";
  expect(withoutClosedInvitation(href, "xyz")).toBeNull();
  const clean = withoutClosedInvitation(href, "abc");
  expect(clean?.href).toBe("https://example.org/play?native-room=1#test");
  expect(withoutClosedInvitation(clean!.href, "abc")).toBeNull();
});

import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { handColumnOffsets } from "../src/client/ddz/hand-layout";
import { Room } from "../src/domain/room";
import { DesktopCampaign } from "../src/client/arcade/DesktopCampaign";
import { PregamePanel } from "../src/client/PregamePanel";

it("centres sparse hands and keeps equal ranks stacked with accessible corners", () => {
  const columns = handColumnOffsets([0, 0, 42, 263]);
  expect(columns).toHaveLength(3);
  const centres = columns.map(
    ({ left, offset }) => left + offset + (116 * 70) / 159 / 2,
  );
  expect(centres[1]).toBeCloseTo(0);
  expect(centres[0]).toBeCloseTo(-centres[2]);
  expect(centres[2]).toBeGreaterThan(25);
  expect(centres[2]).toBeLessThan(50);
});
it.each([1, 2])(
  "campaign pregame and route with %i human players",
  (humans) => {
    const room = new Room("campaign", {
      kind: "miner",
      arcade: true,
      humans,
      ai: humans === 1 ? [{ difficulty: "normal", name: "乙" }] : [],
      training: false,
      team: false,
    });
    const host = room.claim("甲");
    if (humans === 2) room.claim("乙");
    room.seats.forEach((s) => (s.ready = true));
    const pending = renderToStaticMarkup(
      <PregamePanel
        desktop
        snapshot={room.snapshot(host)}
        starting={false}
        onStart={() => {}}
        onReady={() => {}}
        onSeatChange={() => {}}
      />,
    );
    expect(pending).toContain("多游戏远征准备界面");
    expect(pending).not.toContain("所有玩家已准备");
    room.start(host);
    const render = () => {
      const s = room.snapshot(host);
      if (!s.arcade) throw Error("missing campaign");
      return renderToStaticMarkup(
        <DesktopCampaign
          snapshot={{ ...s, arcade: s.arcade }}
          act={() => {}}
          onStart={() => {}}
        />,
      );
    };
    const html = render();
    if (humans === 2) {
      expect(html).toContain("已投票");
      expect(html).toContain("等待甲、乙");
    } else {
      expect(html).not.toContain("已投票");
      expect(html).toContain("选定后立即开始");
      const route = room.snapshot(host).arcade!;
      const base = { run: route.id, stage: route.stage };
      room.arcadeAction(host, {
        type: "vote",
        ...base,
        option: route.options[0].id,
      });
      room.arcadeAction(host, { type: "retreat", ...base });
      const result = render();
      expect(result).toContain("剩余 2 格生命");
      expect(result).toContain("准备下一关");
      expect(result).not.toContain("等待甲");
    }
  },
);

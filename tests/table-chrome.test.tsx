import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import {
  FinishBanner,
  TableStatusChip,
  tableChromeStatus,
} from "../src/client/TableChrome";
import type { Snapshot } from "../src/domain/protocol";

const chrome = (overrides: Partial<Snapshot>) =>
  ({
    paused: false,
    aiPaused: false,
    resolving: false,
    finished: false,
    playing: true,
    candidates: [],
    ...overrides,
  }) as Pick<
    Snapshot,
    "paused" | "aiPaused" | "resolving" | "finished" | "playing" | "candidates"
  >;

it("derives one status for the table header with a fixed priority", () => {
  expect(tableChromeStatus(chrome({}), true)).toEqual({
    state: "pending",
    label: "动作已发送，等待服务器确认…",
  });
  expect(
    tableChromeStatus(
      chrome({ paused: true, candidates: [{}] as never }),
      false,
    ),
  ).toEqual({ state: "paused", label: "有玩家掉线，等待恢复连接" });
  expect(
    tableChromeStatus(chrome({ paused: true, aiPaused: true }), false),
  ).toEqual({ state: "paused", label: "AI 性能测试已暂停" });
  expect(tableChromeStatus(chrome({ resolving: true }), false)).toEqual({
    state: "resolving",
    label: "等待玩家响应",
  });
  expect(
    tableChromeStatus(chrome({ candidates: [{}] as never }), false),
  ).toEqual({ state: "turn", label: "轮到你了" });
  expect(tableChromeStatus(chrome({}), false)).toEqual({
    state: "idle",
    label: "",
  });
});

it("renders one status chip for pending, paused and resolving states", () => {
  const pending = renderToStaticMarkup(
    <TableStatusChip snapshot={chrome({})} pending />,
  );
  expect(pending).toContain('role="status"');
  expect(pending).toContain('data-chrome-state="pending"');
  expect(pending).toContain("动作已发送，等待服务器确认…");

  const paused = renderToStaticMarkup(
    <TableStatusChip snapshot={chrome({ paused: true })} pending={false} />,
  );
  expect(paused).toContain('data-chrome-state="paused"');
  expect(paused).toContain("有玩家掉线，等待恢复连接");

  const resolving = renderToStaticMarkup(
    <TableStatusChip snapshot={chrome({ resolving: true })} pending={false} />,
  );
  expect(resolving).toContain('data-chrome-state="resolving"');
  expect(resolving).toContain("等待玩家响应");
});

it("shows the chip only for the states the table does not express itself", () => {
  expect(
    renderToStaticMarkup(
      <TableStatusChip snapshot={chrome({})} pending={false} />,
    ),
  ).toBe("");
  expect(
    renderToStaticMarkup(
      <TableStatusChip
        snapshot={chrome({ candidates: [{}] as never })}
        pending={false}
        showTurn={false}
      />,
    ),
  ).toBe("");
  expect(
    renderToStaticMarkup(
      <TableStatusChip
        snapshot={chrome({ finished: true, playing: false })}
        pending={false}
      />,
    ),
  ).toBe("");
  expect(
    renderToStaticMarkup(
      <TableStatusChip snapshot={chrome({ finished: true })} pending />,
    ),
  ).toBe("");
});

it("shows one resolving message and only names 无懈可击 in 三国杀", () => {
  const one = renderToStaticMarkup(
    <TableStatusChip
      snapshot={{ ...chrome({ resolving: true }), kind: "sgs" }}
      pending={false}
    />,
  );
  expect(one.match(/等待无懈可击响应/g)).toHaveLength(1);
  const other = renderToStaticMarkup(
    <TableStatusChip
      snapshot={{ ...chrome({ resolving: true }), kind: "scmj" }}
      pending={false}
    />,
  );
  expect(other).toContain("等待玩家响应");
  expect(other).not.toContain("无懈可击");
});

it("uses UNO's real turn even when an out-of-turn action is legal", () => {
  const snapshot = {
    ...chrome({ candidates: [{}] as never }),
    kind: "uno" as const,
    actor: 1,
    state: {
      kind: "uno",
      view: { isStart: true, waitFor: 0 },
    } as Snapshot["state"],
    seats: [{ name: "阿青" }] as Snapshot["seats"],
  };
  expect(tableChromeStatus(snapshot, false)).toEqual({
    state: "turn",
    label: "阿青的回合",
  });
  expect(
    renderToStaticMarkup(
      <TableStatusChip snapshot={snapshot} pending={false} />,
    ),
  ).toContain("阿青的回合");
});

it("renders the finished banner with the end actions", () => {
  const html = renderToStaticMarkup(
    <FinishBanner>
      <button>查看回放</button>
    </FinishBanner>,
  );
  expect(html).toContain('data-chrome-state="finished"');
  expect(html).toContain("对局已结束");
  expect(html).toContain("查看回放");
});

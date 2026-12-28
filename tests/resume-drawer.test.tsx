// @vitest-environment jsdom
import "fake-indexeddb/auto";
import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { act, create } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { ResumeDrawer } from "../src/client/lobby/ResumeDrawer";
import { ClientStore, type RunLink } from "../src/client/storage";

it("keeps unfinished runs and room recovery in a closed drawer", () => {
  const html = renderToStaticMarkup(
    <ResumeDrawer
      busy={false}
      hosted
      hostedGame="飞行棋"
      localSave
      localGame="麻将"
      lastRoom="room-link"
      lastGame="跳棋"
      onRestoreHosted={() => {}}
      onRestoreLocal={() => {}}
      onRestoreNetwork={() => {}}
      onRestoreRun={() => {}}
      onAbandonRun={async () => {}}
    />,
  );
  expect(html).toContain("继续对局");
  expect(html).not.toContain("秘塔远征");
  expect(html).toContain("resume-trigger");
  const drawer = readFileSync("src/client/lobby/ResumeDrawer.tsx", "utf8");
  expect(drawer).toContain("<RunShelf");
  expect(drawer).toContain("其他未完成");
  expect(drawer).toContain("恢复我创建的公网房间");
  expect(drawer).toContain("恢复本地对局");
  expect(drawer).toContain("恢复最近联机房间");
  expect(drawer).toContain("resume-other-game");
  const main = readFileSync("src/main.tsx", "utf8");
  expect(main).toContain("<ResumeDrawer");
  expect(main).not.toContain("recent-rooms");
  expect(main).toMatch(/nativeRuns \? \([\s\S]*?<RunShelf/);
});

it("hides the resume entry when there is no local, network or expedition save", () => {
  const html = renderToStaticMarkup(
    <ResumeDrawer
      busy={false}
      hosted={false}
      localSave={false}
      lastRoom={null}
      onRestoreHosted={() => {}}
      onRestoreLocal={() => {}}
      onRestoreNetwork={() => {}}
      onRestoreRun={() => {}}
      onAbandonRun={async () => {}}
    />,
  );
  expect(html).toBe("");
});

it("names the saved game on the trigger and reveals an expedition-only save", async () => {
  const localHtml = renderToStaticMarkup(
    <ResumeDrawer
      busy={false}
      hosted={false}
      localSave
      localGame="麻将"
      lastRoom={null}
      onRestoreHosted={() => {}}
      onRestoreLocal={() => {}}
      onRestoreNetwork={() => {}}
      onRestoreRun={() => {}}
      onAbandonRun={async () => {}}
    />,
  );
  expect(localHtml).toContain("继续麻将");

  const store = new ClientStore();
  const link: RunLink = {
    id: "resume-drawer-run",
    token: "identity",
    room: "local-room",
    endpoint: null,
    hosted: false,
    updated: 1,
    names: ["远征玩家"],
    floor: 0,
  };
  await store.linkRun(link);
  let view!: ReturnType<typeof create>;
  await act(async () => {
    view = create(
      <ResumeDrawer
        busy={false}
        hosted={false}
        localSave={false}
        lastRoom={null}
        onRestoreHosted={() => {}}
        onRestoreLocal={() => {}}
        onRestoreNetwork={() => {}}
        onRestoreRun={() => {}}
        onAbandonRun={async () => {}}
      />,
    );
  });
  try {
    await vi.waitFor(() =>
      expect(JSON.stringify(view.toJSON())).toContain("继续秘塔远征"),
    );
  } finally {
    act(() => view.unmount());
    await store.abandonRun(link.id);
  }
});

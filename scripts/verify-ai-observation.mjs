import { chromium, expect } from "@playwright/test";
import {
  clickRoomMenuOption,
  endCurrentGame,
  openRoomMenu,
  restoreSavedGame,
  selectLobbyGame,
} from "./browser-controls.mjs";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { TestService } from "./service-harness.mjs";
const directory = await mkdtemp(join(tmpdir(), "onlinebg-ai-observation-"));
const service = new TestService(directory, {
  entry: "src-tauri/resources/hosting/main.mjs",
  staticRoot: resolve("src-tauri/resources/hosting/web"),
});
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    (existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
      ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
      : undefined),
  headless: true,
});
const errors = [];
const requestedThreads = Number(process.env.AI_TEST_THREADS || 4);
try {
  const endpoint = await service.start();
  await mkdir(".tmp/screenshots", { recursive: true });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.addInitScript((threads) => {
    if (!localStorage.getItem("onlinebg.preferences"))
      localStorage.setItem(
        "onlinebg.preferences",
        JSON.stringify({
          benchmarkVisible: true,
          computeDetails: true,
          enhancedGameMotion: true,
          performance: { mode: "multi", threads },
        }),
      );
  }, requestedThreads);
  await page.goto(endpoint);
  await selectLobbyGame(page, "跳棋");
  await page
    .getByRole("button", { name: "6 个困难 AI 性能测试", exact: true })
    .click();
  await page.getByRole("button", { name: "创建房间", exact: true }).click();

  await page.getByRole("button", { name: "开始对局", exact: true }).click();
  await expect(page.locator(".original-game[data-game=tq]")).toBeVisible();
  const menu = await openRoomMenu(page);
  const status = menu.locator(".compute-status");
  await expect(status).toContainText("次/秒", { timeout: 60000 });
  await expect(status).toContainText(/已完成 [1-9]\d* 次决策/, {
    timeout: 60000,
  });
  const available = await page.evaluate(
    () => navigator.hardwareConcurrency || 2,
  );
  await expect(status).toContainText(
    `${Math.min(requestedThreads, available)} 线程`,
  );
  await menu.getByRole("button", { name: "暂停 AI 测试", exact: true }).click();
  await expect(
    menu.getByRole("button", { name: "继续 AI 测试", exact: true }),
  ).toBeVisible();
  const paused = await status.textContent();
  await page.waitForTimeout(500);
  expect(await status.textContent()).toBe(paused);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(page.locator(".original-game .tq-players")).toBeVisible();
  await expect(
    page.locator(".original-game .tq-players [data-game-avatar]"),
  ).toHaveCount(6);
  const resumedMenu = await openRoomMenu(page);
  await resumedMenu
    .getByRole("button", { name: "继续 AI 测试", exact: true })
    .click();
  await expect(
    resumedMenu.getByRole("button", { name: "暂停 AI 测试", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(resumedMenu).toBeHidden();
  await page.reload();
  await restoreSavedGame(page, "恢复本地对局");
  await expect(page.locator(".original-game[data-game=tq]")).toBeVisible();
  const restoredMenu = await openRoomMenu(page);
  await restoredMenu
    .getByRole("button", { name: "暂停 AI 测试", exact: true })
    .click();
  await expect(page.locator(".original-game [data-game-avatar]")).toHaveCount(
    6,
  );
  await endCurrentGame(page);
  await expect(
    page.getByRole("button", { name: "开始对局", exact: true }),
  ).toBeVisible();
  await clickRoomMenuOption(page, "打开设置");
  await page
    .getByRole("navigation", { name: "设置分组" })
    .getByRole("button", { name: "AI 计算", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".surface-resize-handle")).toHaveCount(0);
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  const network = await browser.newPage({
    viewport: { width: 1280, height: 720 },
  });
  network.on("pageerror", (error) => errors.push(String(error)));
  await network.addInitScript(() =>
    localStorage.setItem(
      "onlinebg.preferences",
      JSON.stringify({ benchmarkVisible: true, computeDetails: true }),
    ),
  );
  await network.goto(endpoint);
  await selectLobbyGame(network, "跳棋");
  await network
    .getByRole("button", { name: "6 个困难 AI 性能测试", exact: true })
    .click();
  await network
    .getByRole("button", { name: "联机开房", exact: true })
    .click();
  await network.getByRole("button", { name: "创建房间", exact: true }).click();
  await network.getByRole("button", { name: "开始对局", exact: true }).click();
  const networkMenu = await openRoomMenu(network);
  await expect(networkMenu.locator(".compute-status")).toContainText(
    /已完成 [1-9]\d* 次决策/,
    { timeout: 60000 },
  );
  await networkMenu
    .getByRole("button", { name: "暂停 AI 测试", exact: true })
    .click();
  await expect(
    networkMenu.getByRole("button", { name: "继续 AI 测试", exact: true }),
  ).toBeVisible();
  await network.close();
  await page.screenshot({ path: ".tmp/screenshots/ai-observation.png" });
  expect(errors).toEqual([]);
  console.log(
    "PASS: real six hard AI workers, timing and throughput, pause/resume, complete player avatars, restore and end",
  );
} finally {
  await browser.close();
  await service.stop();
  await rm(directory, { recursive: true, force: true });
}

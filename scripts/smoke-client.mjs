import {
  applyRoomSetup,
  chooseGameAction,
  clickRoomMenuOption,
  endCurrentGame,
  openLobbyAi,
  openRoomSetup,
  restoreSavedGame,
  roomChatButton,
  roomGame,
  readRoomId,
  selectLobbyGame,
  setLobbySeats,
} from "./browser-controls.mjs";
import { tsImport } from "tsx/esm/api";
import { chromium, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";

const { libraryEntries } = await tsImport(
  "../src/client/lobby/library-entries.ts",
  import.meta.url,
);
const endpoint = process.env.TEST_SERVICE || "http://127.0.0.1:8899";
const chrome =
  process.env.CHROME_PATH ||
  (existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : undefined);
const browser = await chromium.launch({
  executablePath: chrome,
  headless: true,
});
const errors = [];
const contexts = [];
const createPage = async () => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  contexts.push(context);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(endpoint);
  return page;
};
const choose = async (page, label, text) => {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: text, exact: true }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
};
try {
  await mkdir(".tmp/screenshots", { recursive: true });
  const page = await createPage();
  await page.getByRole("button", { name: "关于", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "链接", exact: true }),
  ).toHaveAttribute("href", "https://github.com/XYXBlAcG");
  await expect(
    page.getByRole("link", { name: "game", exact: true }),
  ).toHaveAttribute("href", "https://game.hullqin.cn/");
  await page.keyboard.press("Escape");
  await expect(page.locator(".game-card")).toHaveCount(libraryEntries.length);
  await page.getByRole("button", { name: "收藏UNO", exact: true }).click();
  await page.getByRole("button", { name: "收藏", exact: true }).click();
  await expect(page.locator(".game-card")).toHaveCount(1);
  await page.getByRole("button", { name: "全部", exact: true }).click();
  await openLobbyAi(page);
  const slider = page.getByRole("slider", { name: "AI 动作间隔" });
  await slider.focus();
  await slider.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", "1501");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  await choose(page, "外观主题", "深色");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({
    path: ".tmp/screenshots/client-dark.png",
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "创建房间", exact: true }).click();
  await expect(page.locator(".pregame-panel")).toBeVisible();
  await choose(page, "席位 2 类型", "真人");
  await expect(
    page.getByRole("combobox", { name: "当前本地玩家", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "开始对局", exact: true }).click();
  await page.getByRole("button", { name: "我先出牌", exact: true }).waitFor();
  await expect(
    page.getByRole("button", { name: "策略审核", exact: true }),
  ).toHaveCount(0);
  await clickRoomMenuOption(page, "打开设置");
  await page
    .getByRole("navigation", { name: "设置分组" })
    .getByRole("button", { name: "AI 计算", exact: true })
    .click();
  await page
    .getByRole("switch", { name: "记录并显示策略审核", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "策略审核", exact: true }).click();
  await clickRoomMenuOption(page, "打开设置");
  await page
    .getByRole("navigation", { name: "设置分组" })
    .getByRole("button", { name: "AI 计算", exact: true })
    .click();
  await page
    .getByRole("switch", { name: "记录并显示策略审核", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "策略审核", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "我先出牌", exact: true }).waitFor();
  await page.keyboard.press("F2");
  await page.keyboard.press("Enter");
  await page.locator(".uno-table").first().waitFor();
  await page.reload();
  await restoreSavedGame(page, "恢复本地对局");
  await expect(
    page.getByRole("button", { name: "策略审核", exact: true }),
  ).toHaveCount(0);
  await page.locator(".uno-table").first().waitFor();
  await endCurrentGame(page);
  await clickRoomMenuOption(page, "对局记录");
  await page.locator(".record-row").first().waitFor();
  await page.locator(".record-row > button").first().click();
  await expect(
    page
      .locator(".ui-panel-wide")
      .getByRole("button", { name: "结束对局", exact: true }),
  ).toHaveCount(0);
  const progress = page.getByRole("slider", { name: "回放进度" });
  await progress.waitFor();
  await choose(page, "回放速度", "2×");
  await page.getByRole("button", { name: "播放回放", exact: true }).click();
  await expect(progress).toHaveAttribute("aria-valuenow", "1");
  await page.getByRole("button", { name: "重新播放", exact: true }).click();
  await page.getByRole("button", { name: "暂停回放", exact: true }).click();
  await expect(progress).toHaveAttribute("aria-valuenow", "0");
  await page.waitForTimeout(700);
  await expect(progress).toHaveAttribute("aria-valuenow", "0");
  await expect(page.locator(".ui-panel-wide .uno-table").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const setupDialog = await openRoomSetup(page);
  await choose(page, "下一局游戏", "斗地主");
  await applyRoomSetup(page, setupDialog);
  await expect(roomGame(page)).toContainText("斗地主");
  await page.reload();
  await restoreSavedGame(page, "恢复本地对局");
  await expect(roomGame(page)).toContainText("斗地主");
  await page.getByRole("button", { name: "开始对局", exact: true }).click();
  await chooseGameAction(page, "抢地主");
  await expect(page.locator(".ddz-poker[draggable=true]")).toHaveCount(20);
  await endCurrentGame(page);
  await clickRoomMenuOption(page, "关闭房间");
  await page
    .locator(".confirmation-dialog")
    .getByRole("button", { name: "关闭房间", exact: true })
    .click();
  await page.locator(".game-card").first().waitFor();

  const host = await createPage();
  await selectLobbyGame(host, "斗地主");
  await setLobbySeats(host, 3);
  await expect(host.getByRole("slider", { name: "AI 动作间隔" })).toHaveCount(
    0,
  );
  await host.getByRole("button", { name: "联机开房", exact: true }).click();
  await host.getByRole("button", { name: "创建房间", exact: true }).click();
  const header = roomGame(host);
  await header.waitFor();
  const room = await readRoomId(host);
  const guests = [];
  for (const name of ["甲", "乙"]) {
    const guest = await createPage();
    await guest.goto(`${endpoint}/?room=${room}`);
    await guest.getByLabel("昵称", { exact: true }).fill(name);
    await guest.getByRole("button", { name: "加入房间", exact: true }).click();
    await guest.locator(".pregame-panel").waitFor();
    await guest.getByRole("button", { name: "准备", exact: true }).click();
    guests.push(guest);
  }
  await expect(
    host.getByRole("button", { name: "开始对局", exact: true }),
  ).toBeEnabled();
  await host.getByRole("button", { name: "开始对局", exact: true }).click();
  await chooseGameAction(host, "抢地主");
  await expect(host.locator(".ddz-poker[draggable=true]")).toHaveCount(20);
  const card = host.locator(".ddz-poker[draggable=true]").first();
  await card.focus();
  await card.press("Space");
  await host.getByRole("button", { name: /😎 出牌/ }).click();
  await expect(host.locator(".chat-panel")).toBeHidden();
  await expect(guests[0].locator(".chat-panel")).toBeHidden();
  await roomChatButton(guests[0]).click();
  await expect(guests[0].getByLabel("消息", { exact: true })).toBeVisible();
  await guests[0]
    .getByLabel("消息", { exact: true })
    .fill("输入法与聊天不会触发游戏快捷键");
  await guests[0].getByRole("button", { name: "发送", exact: true }).click();
  await expect(roomChatButton(host)).toHaveAccessibleName("聊天 · 1");
  await roomChatButton(host).click();
  await host
    .getByText("输入法与聊天不会触发游戏快捷键", { exact: true })
    .waitFor();
  await guests[0].reload();
  await guests[0].locator(".original-game").waitFor();
  await host.screenshot({
    path: ".tmp/screenshots/client-ddz.png",
    fullPage: true,
  });
  await endCurrentGame(host);
  const nextDialog = await openRoomSetup(host);
  await choose(host, "下一局游戏", "飞行棋");
  await applyRoomSetup(host, nextDialog);
  for (const client of [host, ...guests]) {
    await expect(roomGame(client)).toHaveText("飞行棋");
    expect(await readRoomId(client)).toBe(room);
    await client.locator(".pregame-panel").waitFor();
  }
  for (const guest of guests)
    await guest.getByRole("button", { name: "准备", exact: true }).click();
  await host.getByRole("button", { name: "开始对局", exact: true }).click();
  await guests[0].locator(".original-game").waitFor();
  await endCurrentGame(host);
  await clickRoomMenuOption(guests[0], "离开房间");
  await guests[0].locator(".game-card").first().waitFor();
  await clickRoomMenuOption(host, "关闭房间");
  await host
    .locator(".confirmation-dialog")
    .getByRole("button", { name: "关闭房间", exact: true })
    .click();
  await guests[1].locator(".game-card").first().waitFor();
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(
    "PASS: audit visibility and persistence, controls, dark theme, favorites, keyboard action, local recovery, replay playback/pause/speed, local and three-client game switch, about, three-human DDZ, chat, reconnect, leave and close",
  );
} finally {
  await browser.close();
}

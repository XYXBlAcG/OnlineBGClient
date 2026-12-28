import {
  applyRoomSetup,
  clickRoomMenuOption,
  openRoomMenu,
  openRoomSetup,
  restoreSavedGame,
  roomGame,
  readRoomId,
  selectLobbyGame,
  setLobbySeats,
} from "./browser-controls.mjs";
import { chromium, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { mkdtemp, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { TestService } from "./service-harness.mjs";
const directory = await mkdtemp(join(tmpdir(), "onlinebg-guides-"));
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
const choose = async (page, label, value) => {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: value, exact: true }).click();
};
try {
  const endpoint = await service.start();
  await mkdir(".tmp/screenshots", { recursive: true });
  for (const [kind, name] of [
    ["ccbs", "璀璨宝石"],
    ["dy", "毒药"],
    ["ktd", "卡坦岛"],
    ["sgs", "三国杀"],
    ["tq", "跳棋"],
  ]) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.goto(endpoint);
    await selectLobbyGame(page, name);
    await expect(page.locator(".game-card.active")).toContainText(name);
    await page.getByRole("button", { name: "创建房间", exact: true }).click();
    await expect(page.locator(".pregame-panel")).toBeVisible();
    const guide = page.getByRole("region", { name: `${name}新手引导` });
    const counter = async (region) => {
      const match = (
        await region.locator(".beginner-guide-heading span").innerText()
      ).match(/(\d+)\s*\/\s*(\d+)/);
      expect(match).not.toBeNull();
      return [Number(match[1]), Number(match[2])];
    };
    await expect(guide).toHaveCount(0);
    await clickRoomMenuOption(page, "新手引导");
    await expect(guide).toBeVisible();
    const [firstStep, totalSteps] = await counter(guide);
    expect(firstStep).toBe(1);
    expect(totalSteps).toBeGreaterThanOrEqual(5);
    await expect(guide.locator("ol li")).toHaveCount(3);
    const locate = guide.locator(".beginner-guide-action-row .primary-button");
    await expect(locate).toBeDisabled();
    await page.getByRole("button", { name: "开始对局", exact: true }).click();
    await expect(page.locator(".original-game")).toBeVisible();
    await expect(locate).toBeEnabled();
    await locate.click();
    if (kind === "sgs")
      await expect(guide.getByRole("status")).toContainText("先完成武将选择");
    else await expect(page.locator("[data-guide-focus]").first()).toBeVisible();
    await page.getByRole("button", { name: "返回引导", exact: true }).click();
    const first = await guide.locator("h3").innerText();
    await guide.getByRole("button", { name: "下一步" }).click();
    await expect.poll(async () => (await counter(guide))[0]).toBe(2);
    await guide.getByRole("button", { name: "上一步" }).click();
    await expect(guide.locator("h3")).toHaveText(first);
    await expect
      .poll(() =>
        page.evaluate(
          (game) =>
            JSON.parse(localStorage.getItem("onlinebg.preferences"))
              .beginnerGuides[game],
          kind,
        ),
      )
      .toBe(true);
    await page.reload();
    await restoreSavedGame(page, "恢复本地对局");
    await expect(guide).toHaveCount(0);
    await clickRoomMenuOption(page, "新手引导");
    await expect(guide).toBeVisible();
    await page.setViewportSize({ width: 1024, height: 600 });
    await expect(guide).toBeVisible();
    await expect
      .poll(() =>
        guide.evaluate(
          (node) => node.getBoundingClientRect().right <= window.innerWidth,
        ),
      )
      .toBe(true);
    for (let step = 1; step < totalSteps; step++)
      await guide.getByRole("button", { name: "下一步" }).click();
    expect(await counter(guide)).toEqual([totalSteps, totalSteps]);
    await guide.getByRole("button", { name: "完成引导" }).click();
    await expect(guide).toHaveCount(0);
    await clickRoomMenuOption(page, "新手引导");
    await expect.poll(async () => (await counter(guide))[0]).toBe(1);
    await guide.getByRole("button", { name: "关闭新手引导" }).click();
    await expect(guide).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(
          (game) =>
            JSON.parse(localStorage.getItem("onlinebg.preferences"))
              .beginnerGuides[game],
          kind,
        ),
      )
      .toBe(false);
    await page.setViewportSize({ width: 1440, height: 1000 });
    const host = await context.newPage();
    await host.goto(endpoint);
    await selectLobbyGame(host, name);
    await setLobbySeats(host, 2);
    await host.getByRole("button", { name: "联机开房", exact: true }).click();
    await host.getByRole("button", { name: "创建房间", exact: true }).click();
    await expect(roomGame(host)).toBeVisible();
    const room = await readRoomId(host);
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const mobile = await mobileContext.newPage();
    mobile.on("pageerror", (error) => errors.push(String(error)));
    await mobile.goto(`${endpoint}/?room=${room}`);
    await mobile.getByLabel("昵称", { exact: true }).fill("新手");
    await mobile.getByRole("button", { name: "加入房间", exact: true }).click();
    await mobile.locator(".pregame-panel").waitFor();
    await expect(mobile.locator(".mobile-shell")).toBeVisible();
    const mobileMenu = await openRoomMenu(mobile);
    await expect(
      mobileMenu.getByRole("button", { name: /新手引导|关闭新手引导/ }),
    ).toHaveCount(0);
    await mobile.keyboard.press("Escape");
    await expect(mobileMenu).toBeHidden();
    await clickRoomMenuOption(host, "新手引导");
    const hostGuide = host.getByRole("region", { name: `${name}新手引导` });
    await expect(hostGuide).toBeVisible();
    expect(await counter(hostGuide)).toEqual([1, totalSteps]);
    await hostGuide.getByRole("button", { name: "下一步" }).focus();
    await hostGuide.getByRole("button", { name: "下一步" }).press("Enter");
    await expect
      .poll(async () => (await counter(hostGuide))[0])
      .toBe(2);
    expect(
      await hostGuide.evaluate(
        (node) => node.getBoundingClientRect().right <= window.innerWidth,
      ),
    ).toBe(true);
    await host.screenshot({
      path: `.tmp/screenshots/guide-${kind}-desktop.png`,
    });
    for (const target of ["UNO", name]) {
      const dialog = await openRoomSetup(host);
      await choose(host, "下一局游戏", target);
      await applyRoomSetup(host, dialog);
      await expect(roomGame(mobile)).toContainText(target);
      await expect(host.locator(".beginner-guide-content")).toHaveCount(0);
      await expect(mobile.locator(".beginner-guide-content")).toHaveCount(0);
      await clickRoomMenuOption(host, "新手引导");
      const nextGuide = host.getByRole("region", {
        name: `${target}新手引导`,
      });
      await expect(nextGuide).toBeVisible();
      await expect.poll(async () => (await counter(nextGuide))[0]).toBe(1);
    }
    await mobileContext.close();
    await context.close();
  }
  expect(errors).toEqual([]);
  console.log(
    "PASS: five opt-in desktop beginner guides, navigation, completion, independent persisted preferences, network layout and hidden mobile guide entry",
  );
} finally {
  await browser.close();
  await service.stop();
  await rm(directory, { recursive: true, force: true });
}

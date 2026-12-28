import { chromium, expect } from "@playwright/test";
import { TestService } from "./service-harness.mjs";
import { readRoomId, roomGame } from "./browser-controls.mjs";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = await mkdtemp(join(tmpdir(), "onlinebg-main-path-"));
const service = new TestService(directory);
const chrome =
  process.env.CHROME_PATH ||
  (existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : undefined);
const errors = [];
const watch = (page, label) => {
  page.on("pageerror", (error) => errors.push(`${label}: ${error}`));
  return page;
};
const version = async (page) =>
  Number(await page.locator(".original-game").getAttribute("data-game-version"));
let browser;
let host;
let guest;

try {
  const endpoint = await service.start();
  console.log(`service ready: ${endpoint}`);

  const document = await fetch(endpoint);
  expect(document.status).toBe(200);
  expect(document.headers.get("cache-control")).toBe("no-cache");
  const etag = document.headers.get("etag");
  expect(etag).toBeTruthy();
  expect(
    (await fetch(endpoint, { headers: { "If-None-Match": etag } })).status,
  ).toBe(304);
  const html = await document.text();
  const asset = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  expect(asset).toBeTruthy();
  const assetResponse = await fetch(`${endpoint}${asset}`);
  expect(assetResponse.status).toBe(200);
  expect(assetResponse.headers.get("cache-control")).toContain("immutable");

  if (process.env.SMOKE_SKIP_BROWSER !== "1") {
    browser = await chromium.launch({ executablePath: chrome, headless: true });
    host = watch(
      await (
        await browser.newContext({ viewport: { width: 1280, height: 900 } })
      ).newPage(),
      "host",
    );
    await host.goto(endpoint);
    await host.getByRole("button", { name: "联机开房", exact: true }).click();
    await host.getByRole("button", { name: "创建房间", exact: true }).click();
    await roomGame(host).waitFor();
    const room = await readRoomId(host);

    guest = watch(
      await (
        await browser.newContext({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
          deviceScaleFactor: 2,
        })
      ).newPage(),
      "guest",
    );
    await guest.goto(`${endpoint}/?room=${room}`);
    await guest.getByLabel("昵称", { exact: true }).fill("手机玩家");
    await guest
      .getByRole("button", { name: /加入(房间| \/ 恢复房间)/ })
      .click();
    await guest.getByRole("button", { name: "准备", exact: true }).click();

    const start = host.getByRole("button", { name: "开始对局", exact: true });
    await expect(start).toBeEnabled();
    await start.click();
    await host.locator(".original-game").waitFor();
    await guest.locator(".original-game").waitFor();
    await expect(roomGame(guest)).toContainText("UNO");

    let last = await version(host);
    let steps = 0;
    for (let index = 0; index < 3; index++) {
      if (!(await actOnce(host, guest))) break;
      await expect
        .poll(() => version(host), { timeout: 10000 })
        .toBeGreaterThan(last);
      last = await version(host);
      steps++;
    }
    expect(steps).toBeGreaterThan(0);

    await guest.reload();
    const resume = guest.getByRole("button", {
      name: /加入(房间| \/ 恢复房间)/,
    });
    if (await resume.isVisible().catch(() => false)) await resume.click();
    await guest.locator(".original-game").waitFor();
    await expect(roomGame(guest)).toContainText("UNO");

    expect(errors).toEqual([]);
    console.log(
      `PASS main path: room ${room}, mobile guest joined, ${steps} UNO step(s), refresh recovered`,
    );
  } else console.log("PASS static cache: document revalidates, hashed asset immutable");
} catch (error) {
  if (browser) {
    await mkdir(".tmp/main-path", { recursive: true }).catch(() => {});
    for (const [name, page] of [
      ["host", host],
      ["guest", guest],
    ])
      await page
        ?.screenshot({ path: `.tmp/main-path/${name}.png` })
        .catch(() => {});
  }
  throw error;
} finally {
  await browser?.close();
  await service.stop();
  await rm(directory, { recursive: true, force: true });
}

async function actOnce(host, guest) {
  for (const page of [host, guest]) {
    const first = page.getByRole("button", { name: "我先出牌", exact: true });
    if (await first.isVisible().catch(() => false) && await first.isEnabled()) {
      await first.click();
      return true;
    }
    const draw = page.getByRole("button", { name: /^(摸牌|摸 \d+ 张|不出)$/ }).first();
    if (await draw.isVisible().catch(() => false) && await draw.isEnabled()) {
      await draw.click();
      return true;
    }
  }
  return false;
}

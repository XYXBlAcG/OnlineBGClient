import {
  chooseRoomOption,
  clickRoomMenuOption,
  openRoomMenu,
  pinchMap,
  selectLobbyGame,
  setLobbySeats,
} from "./browser-controls.mjs";
import { chromium, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { mkdtemp, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { TestService } from "./service-harness.mjs";
const directory = await mkdtemp(join(tmpdir(), "onlinebg-viewport-"));
const service = new TestService(directory, {
  entry: "src-tauri/resources/hosting/main.mjs",
  staticRoot: resolve("src-tauri/resources/hosting/web"),
});
const games = [
  ["ktd", "卡坦岛", 2],
  ["ktd", "卡坦岛", 4],
  ["ktd", "卡坦岛", 8],
  ["ccbs", "璀璨宝石", 2],
  ["sgs", "三国杀", 8],
  ["dy", "毒药", 2],
  ["tq", "跳棋", 2],
  ["fxq", "飞行棋", 2],
  ["uno", "UNO", 2],
  ["ddz", "斗地主", 3],
];
await build({
  entryPoints: ["src/domain/room.ts", "src/server/storage.ts"],
  outdir: ".tmp/viewport-fixtures",
  bundle: true,
  platform: "node",
  format: "esm",
});
const { Room } = await import("../.tmp/viewport-fixtures/domain/room.js");
const { RoomStore } =
  await import("../.tmp/viewport-fixtures/server/storage.js");
const store = new RoomStore(join(directory, "rooms.sqlite"));
const fixtures = new Map();
for (const [kind, , players] of games) {
  const id = `v-${kind}-${players}`;
  const room = new Room(
    id,
    { kind, humans: players, ai: [], team: false, training: false },
    id,
  );
  const tokens = Array.from({ length: players }, (_, i) =>
    room.claim(`玩家${i + 1}`),
  );
  room.seats.forEach((seat) => (seat.ready = true));
  room.start(tokens[0]);
  store.save(room);
  fixtures.set(id, tokens[0]);
}
store.close();
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    (existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
      ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
      : undefined),
  headless: true,
});
const errors = [];
try {
  const endpoint = await service.start();
  await mkdir(".tmp/screenshots", { recursive: true });
  for (const [kind, description, players] of games) {
    for (const mobile of [false, true]) {
      const context = await browser.newContext({
        isMobile: mobile,
        hasTouch: mobile,
        viewport: { width: 1280, height: 720 },
      });
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(String(error)));
      if (mobile) {
        const room = `v-${kind}-${players}`;
        await page.addInitScript(
          ({ room, token }) =>
            localStorage.setItem(`room:${location.origin}:${room}`, token),
          { room, token: fixtures.get(room) },
        );
        await page.goto(`${endpoint}/?room=${room}`);
      } else {
        await page.goto(endpoint);
        await selectLobbyGame(page, description);
        if (kind !== "ddz") await setLobbySeats(page, players);
        await page
          .getByRole("button", { name: "创建房间", exact: true })
          .click();
        await page
          .getByRole("button", { name: "开始对局", exact: true })
          .click();
      }
      await expect(page.locator(".original-game")).toBeVisible();
      for (const size of mobile
        ? [
            { width: 390, height: 844 },
            { width: 844, height: 390 },
          ]
        : [
            { width: 1280, height: 720 },
            { width: 1366, height: 768 },
            { width: 1280, height: 600 },
          ]) {
        console.log(
          `VIEWPORT ${kind}/${players}/${mobile ? "touch" : "mouse"} ${size.width}x${size.height}`,
        );
        await page.setViewportSize(size);
        await expect
          .poll(() =>
            page
              .locator(".game-stage")
              .evaluate(
                (node) =>
                  node.getBoundingClientRect().bottom <= innerHeight + 1,
              ),
          )
          .toBe(true);
        await expect
          .poll(() =>
            page.evaluate(
              () => document.documentElement.scrollHeight <= innerHeight + 1,
            ),
          )
          .toBe(true);
        if (kind === "ktd") {
          const mapHeight = await page
            .locator(".map-scroll")
            .evaluate((node) => node.clientHeight);
          if (mapHeight <= 70) {
            await page.screenshot({
              path: ".tmp/screenshots/viewport-small.png",
            });
            console.log({
              kind,
              players,
              size,
              mapHeight,
              layout: await page.locator(".game-area").evaluate((node) =>
                [...node.children].map((c) => ({
                  class: c.className,
                  height: c.getBoundingClientRect().height,
                })),
              ),
              board: await page.locator(".original-game").evaluate((node) =>
                [...node.children].map((c) => ({
                  class: c.className,
                  height: c.getBoundingClientRect().height,
                })),
              ),
            });
          }
          expect(mapHeight).toBeGreaterThan(70);
          await expect(page.locator(".catan-hand-panel")).toBeVisible();
          const landscape = mobile && size.width > size.height;
          if (landscape) {
            await expect(page.locator(".map-tools")).toBeHidden();
            await pinchMap(page, 1.5);
          } else {
            await page
              .getByRole("button", { name: "放大地图", exact: true })
              .click();
            await page
              .getByRole("button", { name: "移动地图", exact: true })
              .click();
          }
          await expect(page.locator(".map-tools output")).toHaveText("150%");
          const bounds = await page.locator(".map-scroll").boundingBox();
          if (mobile) {
            const session = await context.newCDPSession(page),
              x = bounds.x + bounds.width / 2,
              y = bounds.y + bounds.height / 2;
            try {
              await session.send("Input.dispatchTouchEvent", {
                type: "touchStart",
                touchPoints: [{ x, y }],
              });
              for (let step = 1; step <= 4; step++)
                await session.send("Input.dispatchTouchEvent", {
                  type: "touchMove",
                  touchPoints: [{ x: x - 10 * step, y: y - 7.5 * step }],
                });
              await session.send("Input.dispatchTouchEvent", {
                type: "touchEnd",
                touchPoints: [],
              });
            } finally {
              await session.detach();
            }
          } else {
            await page.mouse.move(
              bounds.x + bounds.width / 2,
              bounds.y + bounds.height / 2,
            );
            await page.mouse.down();
            await page.mouse.move(
              bounds.x + bounds.width / 2 - 40,
              bounds.y + bounds.height / 2 - 30,
              { steps: 4 },
            );
            await page.mouse.up();
          }
          await expect
            .poll(() =>
              page
                .locator(".map-scroll")
                .evaluate((node) => node.scrollLeft > 0 || node.scrollTop > 0),
            )
            .toBe(true);
          if (landscape) {
            await pinchMap(page, 2 / 3);
            await expect(page.locator(".map-tools output")).toHaveText("100%");
          } else {
            await page
              .getByRole("button", { name: "适配窗口", exact: true })
              .click();
          }
        }
      }
      await page.setViewportSize(
        mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 },
      );
      if (!mobile && ["ktd", "ccbs", "sgs", "dy", "tq"].includes(kind)) {
        await clickRoomMenuOption(page, "新手引导");
        await expect(page.locator(".beginner-guide-content")).toBeVisible();
        await expect(
          page.getByRole("button", { name: "下一步", exact: true }),
        ).toBeInViewport();
        const overflow = await page.evaluate(() => {
          if (document.documentElement.scrollHeight <= innerHeight + 1)
            return null;
          const show = (el) => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return {
              tag: el.tagName,
              cls: typeof el.className === "string" ? el.className : "",
              top: Math.round(r.top),
              bottom: Math.round(r.bottom),
              left: Math.round(r.left),
              right: Math.round(r.right),
              w: Math.round(r.width),
              h: Math.round(r.height),
              pos: cs.position,
              display: cs.display,
            };
          };
          return {
            innerWidth,
            innerHeight,
            docScrollHeight: document.documentElement.scrollHeight,
            bodyScrollHeight: document.body.scrollHeight,
            over: [...document.querySelectorAll("body *")]
              .map((el) => show(el))
              .filter(
                (x) =>
                  x.w > 0 &&
                  x.h > 0 &&
                  (x.bottom > innerHeight + 1 ||
                    x.right > innerWidth + 1 ||
                    x.bottom < -1),
              )
              .slice(0, 20),
          };
        });
        if (overflow) console.log("OVERFLOW", kind, players, mobile, size, overflow);
        expect(overflow).toBeNull();
        await page.getByRole("button", { name: "下一步", exact: true }).click();
        await page
          .locator(".sidebar-tabs")
          .getByRole("button", { name: "聊天", exact: true })
          .click();
        await expect(page.locator(".chat-panel")).toBeVisible();
        await page
          .locator(".sidebar-tabs")
          .getByRole("button", { name: "引导", exact: true })
          .click();
        await expect(page.locator(".beginner-guide-content")).toContainText(
          "第 2 步",
        );
        await page
          .getByRole("button", { name: "关闭新手引导", exact: true })
          .click();
      }
      if (mobile) {
        const menu = await openRoomMenu(page);
        await expect(
          menu.getByRole("button", { name: /新手引导|关闭新手引导/ }),
        ).toHaveCount(0);
        await chooseRoomOption(page, /^沉浸牌桌/);
        await expect(page.locator(".room-sidebar")).toBeHidden();
        await expect(page.locator(".room-toolbar")).toBeHidden();
        await page.locator(".immersive-chat").tap();
        await expect(page.locator(".room-sidebar")).toBeVisible();
        await expect(page.locator(".chat-panel")).toBeVisible();
        await page
          .locator(".sidebar-tabs")
          .getByRole("button", { name: "关闭辅助区域", exact: true })
          .tap();
        await expect(page.locator(".room-sidebar")).toBeHidden();
        await page
          .locator(".focus-controls")
          .getByRole("button", { name: "退出沉浸", exact: true })
          .tap();
        await expect(page.locator(".mobile-immersive")).toHaveCount(0);
        await expect(page.locator(".room-toolbar")).toBeVisible();
      }
      await page.screenshot({
        path: `.tmp/screenshots/viewport-${kind}-${players}-${mobile ? "mobile" : "desktop"}.png`,
      });
      console.log(
        JSON.stringify({
          kind,
          players,
          heights: await page.locator(".original-game").evaluate((node) => ({
            available: node.clientHeight,
            content: node.scrollHeight,
            children: [...node.children].map((child) => ({
              class: child.className,
              height: Math.round(child.getBoundingClientRect().height),
            })),
          })),
        }),
      );
      await context.close();
    }
  }
  expect(errors).toEqual([]);
  console.log(
    "PASS: eight games, Catan 2/4/8 maps, low-height windows, portrait/landscape, shared sidebar and focus mode",
  );
} finally {
  await browser.close();
  await service.stop();
  await rm(directory, { recursive: true, force: true });
}

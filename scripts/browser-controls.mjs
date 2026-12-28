import { expect } from "@playwright/test";
import { roomSurface } from "../src/client/room-surface.ts";
export const roomRegion = (page) =>
  page.getByRole("region", { name: roomSurface.region, exact: true });
export const roomGame = (page) =>
  roomRegion(page).getByLabel(roomSurface.game, { exact: true });
export async function readRoomId(page) {
  const region = roomRegion(page);
  await expect(region).toBeVisible();
  await expect(region).toHaveAttribute(roomSurface.id, /\S+/);
  return region.getAttribute(roomSurface.id);
}
const buttonName = (name) =>
  typeof name === "string" ? { name, exact: true } : { name };

export async function selectLobbyGame(page, name) {
  await page.getByRole("button", { name: `选择${name}`, exact: true }).click();
}

export async function setLobbySeats(page, humans, total = humans) {
  const settle = (input) =>
    input.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => setTimeout(resolve, 0)),
        ),
    );
  const humanInput = page.getByRole("textbox", {
    name: "真人人数",
    exact: true,
  });
  await humanInput.fill(String(humans));
  await expect(humanInput).toHaveValue(String(humans));
  await settle(humanInput);
  await humanInput.press("Enter");
  await expect(humanInput).toHaveValue(String(humans));
  await settle(humanInput);
  const totalInput = page.getByRole("textbox", {
    name: "总席位",
    exact: true,
  });
  if (await totalInput.count()) {
    await totalInput.fill(String(total));
    await expect(totalInput).toHaveValue(String(total));
    await settle(totalInput);
    await totalInput.press("Enter");
    await expect(totalInput).toHaveValue(String(total));
  } else {
    await expect(
      page.getByLabel("总席位", { exact: true }),
    ).toHaveText(new RegExp(`^${total}\\s*人$`));
  }
}

export async function openLobbyAi(page) {
  const details = page.locator("details.lobby-ai");
  await expect(details).toBeVisible();
  if (!(await details.evaluate((node) => node.open))) {
    await details.locator("summary").click();
  }
  await expect(details).toHaveAttribute("open", "");
  return details;
}

export function roomChatButton(page) {
  return page
    .locator(".room-toolbar")
    .getByRole("button", { name: /^聊天(?: · \d+)?$/ });
}

export async function chooseRoomOption(page, name, method = "click") {
  const dialog = await openRoomMenu(page);
  await dialog.getByRole("button", buttonName(name))[method]();
}

export async function openRoomMenu(page) {
  const dialog = page.getByRole("dialog", { name: "房间菜单", exact: true });
  if (await dialog.isVisible().catch(() => false)) return dialog;
  await page.getByRole("button", { name: "房间菜单", exact: true }).click();
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function clickRoomMenuOption(page, name) {
  const dialog = await openRoomMenu(page);
  await dialog.getByRole("button", buttonName(name)).click();
}

export async function openRoomSetup(page) {
  const menu = await openRoomMenu(page);
  await menu
    .locator('[data-room-action="setup"]')
    .filter({ hasText: /换游戏|更换游戏/ })
    .first()
    .click();
  const dialog = page.getByRole("dialog", {
    name: /^(换游戏与调整席位|规划下一局)$/,
  });
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function applyRoomSetup(page, dialog) {
  await dialog.locator(".next-room-apply .primary-button").click();
  await page.waitForTimeout(150);
  const confirmation = page.locator(".confirmation-dialog");
  if (await confirmation.isVisible().catch(() => false)) {
    await confirmation
      .getByRole("button", { name: "应用配置", exact: true })
      .click();
  }
  await expect(dialog).toBeHidden();
  await expect(confirmation).toBeHidden();
}

export async function chooseGameAction(page, label) {
  await page.getByRole("button", { name: /^游戏操作/ }).click();
  const menu = page.getByRole("listbox", { name: "合法游戏动作", exact: true });
  await expect(menu).toBeVisible();
  await menu.getByRole("option", buttonName(label)).click();
  await page
    .locator(".game-command-menu")
    .getByRole("button", { name: /^确认/ })
    .click();
  await expect(menu).toBeHidden();
}

export async function endCurrentGame(page) {
  await clickRoomMenuOption(page, "结束对局");
  const confirmation = page.locator(".confirmation-dialog");
  await expect(confirmation).toBeVisible();
  await confirmation
    .getByRole("button", { name: "结束对局", exact: true })
    .click();
  await expect(confirmation).toBeHidden();
  await expect(page.locator(".pregame-panel")).toBeVisible();
}

export async function restoreSavedGame(page, label) {
  await page.locator(".app-nav .resume-trigger").click();
  const dialog = page.getByRole("dialog", { name: "继续对局", exact: true });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: new RegExp(`^${label}`) }).click();
}

export async function placeCatanBuilding(page, peers = [page]) {
  const board = page.locator('.original-game[data-game="ktd"]');
  await expect(board).toHaveAttribute("data-game-version", /\d+/);
  const version = Number(await board.getAttribute("data-game-version"));
  const spot = board.locator(".ktd-build-spot").first();
  const target = (await spot.count())
    ? spot
    : board.locator('[data-guide-target="ktd.build"]').first();
  if (await page.evaluate(() => navigator.maxTouchPoints > 0))
    await target.tap();
  else await target.click();
  for (const peer of peers)
    await expect(
      peer.locator('.original-game[data-game="ktd"]'),
    ).toHaveAttribute("data-game-version", String(version + 1));
}

export async function pinchMap(page, ratio) {
  const bounds = await page.locator(".map-scroll").boundingBox();
  expect(bounds).not.toBeNull();
  const session = await page.context().newCDPSession(page),
    x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2,
    radius = Math.min(60, bounds.width / (4 * Math.max(1, ratio)));
  const points = (scale) => [
    { id: 0, x: x - radius * scale, y },
    { id: 1, x: x + radius * scale, y },
  ];
  try {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: points(1),
    });
    for (let step = 1; step <= 6; step++) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: points(1 + ((ratio - 1) * step) / 6),
      });
      await page.waitForTimeout(20);
    }
  } finally {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await session.detach();
  }
}

import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

it("keeps compact controls, buttons and text fields on the reduced height scale", () => {
  const tokens = read("src/client/ui/design-tokens.css");
  expect(tokens).toContain("--control-height: calc(34px * var(--ui-scale));");
  expect(tokens).toContain(
    "--control-height-compact: calc(32px * var(--ui-scale));",
  );
  expect(tokens).toContain(
    "--control-padding-y: calc(6px * var(--ui-scale));",
  );
  const styles = read("src/styles.css");
  expect(styles).toContain("min-height: calc(42px * var(--ui-scale))");
  expect(styles).toContain(
    ".mobile-shell button,\n.mobile-shell .ui-select {\n  min-height: 40px;\n}",
  );
  expect(styles).toContain(
    ".mobile-shell input {\n  min-height: 40px;\n}",
  );
  expect(read("src/client/lobby/lobby.css")).toContain(
    "height: calc(36px * var(--ui-scale));",
  );
});

it("covers invite, party, next-room and focus surfaces with the room palette", () => {
  const skins = read("src/client/ui/table-skins.css");
  for (const selector of [
    ".ui-panel.invite-panel",
    ".ui-panel.party-panel",
    ".ui-panel.next-room-setup",
    "& .focus-controls",
    ".focus-controls",
  ])
    expect(skins).toContain(selector);
  expect(skins).toContain("background: var(--canvas);");
  expect(read("src/client/Invite.tsx")).toContain('className="invite-panel"');
});

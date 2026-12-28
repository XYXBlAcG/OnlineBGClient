import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { OriginalGame } from "../src/client/OriginalGame";
import { Room } from "../src/domain/room";

it("wires legal village spots into the catan map overlay", () => {
  vi.stubGlobal("window", {
    addEventListener() {},
    removeEventListener() {},
  });
  vi.stubGlobal("document", {
    createElement: () => ({ setAttribute() {}, clientWidth: 16 }),
    body: { appendChild() {}, removeChild() {} },
  });
  const room = new Room("catan-overlay-render", {
    kind: "ktd",
    humans: 3,
    ai: [],
    team: false,
    training: false,
  });
  const tokens = ["甲", "乙", "丙"].map((name) => room.claim(name));
  room.seats.forEach((seat) => {
    seat.ready = true;
  });
  room.start(tokens[0]);
  let renderer!: ReactTestRenderer;
  try {
    act(() => {
      renderer = create(
        <OriginalGame
          snapshot={room.snapshot(tokens[0])}
          end={() => {}}
          act={(action) =>
            room.act(tokens[0], `build-${room.version}`, room.version, action)
          }
        />,
      );
    });
    expect(
      renderer.root.findAll(
        (node) => node.props.className === "ktd-build-overlay-layer",
      ),
    ).toHaveLength(1);
    const spots = renderer.root.findAll(
      (node) =>
        node.type === "g" && node.props.className === "ktd-build-spot",
    );
    expect(spots.length).toBeGreaterThan(0);
    const version = room.version;
    act(() => {
      spots[0].props.onClick({
        preventDefault() {},
        stopPropagation() {},
      });
    });
    expect(room.version).toBe(version + 1);
  } finally {
    act(() => renderer?.unmount());
    vi.unstubAllGlobals();
  }
});

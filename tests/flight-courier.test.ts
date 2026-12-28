import { expect, it } from "vitest";
import { Box3, Mesh } from "three";
import { buildCourier, squadronMark } from "../src/client/flight/courierPlane";

it("keeps four unique flight emblems and the board asset budget", () => {
  const symbols = new Set();
  for (let team = 0; team < 4; team++) {
    symbols.add(JSON.stringify(squadronMark(team)));
    const model = buildCourier(team, "royalblue", team + 1);
    const bounds = new Box3().setFromObject(model);
    expect(bounds.max.x - bounds.min.x).toBeCloseTo(1.45, 3);
    expect(bounds.min.y).toBeCloseTo(0.071, 3);
    let triangles = 0;
    let draws = 0;
    model.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      draws++;
      const geo = part.geometry;
      triangles += (geo.index?.count ?? geo.getAttribute("position").count) / 3;
    });
    expect(draws).toBeLessThanOrEqual(6);
    expect(triangles).toBeLessThanOrEqual(4500);
  }
  expect(symbols.size).toBe(4);
});

it("shares geometry without spinning the other planes on the team", () => {
  const model = buildCourier(2, "red");
  const copy = model.clone();
  const a = model.getObjectByName("Propeller")!;
  const b = copy.getObjectByName("Propeller")!;
  expect((a.children[0] as Mesh).geometry).toBe((b.children[0] as Mesh).geometry);
  b.rotation.z += 1;
  expect(a.rotation.z).not.toBe(b.rotation.z);
});

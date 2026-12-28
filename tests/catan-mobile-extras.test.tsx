import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CatanMobileExtras } from "../src/client/catan/CatanMobileExtras";
import { catanPlayerTotal } from "../src/client/catan/useCatanStripAnnotations";

it("renders five fixed self resources and a details toggle", () => {
  const html = renderToStaticMarkup(
    <CatanMobileExtras resources={[2, 0, 1, 0, 3]} selecting />,
  );
  expect(html).toContain('data-catan-selecting="true"');
  expect(html.match(/class="catan-self-resource"/g)).toHaveLength(5);
  const labels = ["木材", "砖块", "羊毛", "谷物", "矿石"];
  let last = -1;
  for (const label of labels) {
    const index = html.indexOf(label);
    expect(index).toBeGreaterThan(last);
    last = index;
  }
  expect(html).toContain('data-resource="lumber"');
  expect(html).toContain('data-count="0"');
  expect(html).toContain("银行与帮助");
  expect(html).toContain('aria-expanded="false"');
});

it("renders zero resources without dropping fixed slots", () => {
  const html = renderToStaticMarkup(
    <CatanMobileExtras resources={null} selecting={false} />,
  );
  expect(html.match(/class="catan-self-resource"/g)).toHaveLength(5);
  expect(html.match(/data-count="0"/g)).toHaveLength(5);
  expect(html).not.toContain("data-catan-selecting");
});

it("sums resource and development cards for compact player rows", () => {
  expect(
    catanPlayerTotal({ resources: [1, 0, 2, 0, 1], cards: [0, 1] }),
  ).toBe(5);
  expect(catanPlayerTotal(undefined)).toBe(0);
});

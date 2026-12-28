import { expect, it } from "vitest";
import { bannerEffectMotion } from "../src/client/effect-motion";
import type { InteractionStyle } from "../src/domain/social";

const styles: InteractionStyle[] = [
  "splat",
  "impact",
  "bloom",
  "shine",
  "orbit",
  "bounce",
  "shock",
  "fire",
  "rain",
  "float",
  "cloud",
  "confetti",
];

it("横幅特效动效覆盖整段横幅生命周期，并在退场前完成粒子散开", () => {
  for (const style of styles) {
    for (const duration of [1100, 2500]) {
      const frames = bannerEffectMotion(style, duration);
      expect(frames.duration).toBe(duration);
      expect(frames.body[0].offset).toBe(0);
      expect(frames.body[0].opacity).toBe(0);
      expect(frames.body.at(-1)!.offset).toBe(1);
      expect(frames.body.at(-1)!.opacity).toBe(0);
      expect(frames.body.at(-2)!.opacity).toBe(1);
      for (let i = 1; i < frames.body.length; i++)
        expect(frames.body[i].offset!).toBeGreaterThan(
          frames.body[i - 1].offset!,
        );
      expect(
        frames.impactAt + 3 * frames.stagger + frames.fragmentDuration,
      ).toBeLessThanOrEqual(frames.duration);
      expect(frames.exitAt).toBeGreaterThan(frames.impactAt);
      expect(
        frames.impactAt + 3 * frames.stagger + frames.fragmentDuration,
      ).toBeLessThanOrEqual(frames.exitAt);
      expect(frames.fragments).toHaveLength(14);
      for (const fragment of frames.fragments) {
        expect(fragment[0].opacity).toBe(0);
        expect(fragment.at(-1)!.opacity).toBe(0);
        let last = 0;
        for (const key of fragment) {
          const offset = key.offset ?? (key === fragment.at(-1) ? 1 : 0);
          expect(offset).toBeGreaterThanOrEqual(last);
          last = offset;
        }
      }
      expect(frames.ringDuration).toBeGreaterThanOrEqual(420);
      expect(frames.ringDuration).toBeLessThanOrEqual(760);
      expect(String(frames.body[0].transform)).toContain(
        "translate(calc(-50% + ",
      );
    }
  }
});

it("横幅特效粒子扩散随屏幕宽度收窄而缩小", () => {
  const reach = (spread: number) => {
    const { fragments } = bannerEffectMotion("confetti", 2500, 1.25, spread);
    return Math.max(
      ...fragments.map((keys) => {
        const match = /calc\(-50% \+ (-?[\d.]+)px\)/.exec(
          String(keys.at(-1)!.transform),
        );
        return Math.abs(Number(match?.[1] ?? 0));
      }),
    );
  };
  expect(reach(0.55)).toBeLessThan(reach(1));
  expect(reach(0.55)).toBeGreaterThan(0);
});

export const GOLF_LOCATOR_CYCLE_SECONDS = 1.9;
export const GOLF_LOCATOR_BASE_OPACITY = 0.46;
export const GOLF_LOCATOR_PEAK_OPACITY = 1;
export const GOLF_LOCATOR_INACTIVE_OPACITY = 0.52;

export interface GolfLocatorPulse {
  opacity: number;
  scale: number;
}

const easeOut = (value: number) => 1 - (1 - value) * (1 - value);

export function golfLocatorPulse(
  elapsed: number,
  reducedMotion: boolean,
  active = true,
): GolfLocatorPulse {
  if (!active)
    return {
      opacity: reducedMotion ? 0.68 : GOLF_LOCATOR_INACTIVE_OPACITY,
      scale: 1,
    };
  if (reducedMotion)
    return { opacity: 0.98, scale: 1 };
  const phase =
    ((elapsed % GOLF_LOCATOR_CYCLE_SECONDS) + GOLF_LOCATOR_CYCLE_SECONDS) %
    GOLF_LOCATOR_CYCLE_SECONDS;
  const rise = 0.26;
  const fade = 1.08;
  if (phase < rise) {
    const k = easeOut(phase / rise);
    return {
      opacity:
        GOLF_LOCATOR_BASE_OPACITY +
        (GOLF_LOCATOR_PEAK_OPACITY - GOLF_LOCATOR_BASE_OPACITY) * k,
      scale: 1.16 - 0.14 * k,
    };
  }
  if (phase < fade) {
    const k = easeOut((phase - rise) / (fade - rise));
    return {
      opacity:
        GOLF_LOCATOR_PEAK_OPACITY -
        (GOLF_LOCATOR_PEAK_OPACITY - GOLF_LOCATOR_BASE_OPACITY) * k,
      scale: 1.02 + 0.14 * k,
    };
  }
  return { opacity: GOLF_LOCATOR_BASE_OPACITY, scale: 1.16 };
}

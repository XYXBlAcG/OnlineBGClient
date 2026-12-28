import type { InteractionStyle } from "../domain/social";
interface StyleProfile {
  spin: boolean;
  spinTurns: number;
  wobble: number;
  arc: number;
  curve: number;
  launchBack: number;
  impactScale: number;
  recoilY: number;
  exitX: number;
  exitY: number;
  exitScale: number;
  restY: number;
  restRot: number;
}
const profiles: Record<InteractionStyle, StyleProfile> = {
  splat: {
    spin: false,
    spinTurns: 0,
    wobble: 8,
    arc: 1.15,
    curve: 0,
    launchBack: 18,
    impactScale: 1.16,
    recoilY: 14,
    exitX: 0,
    exitY: 34,
    exitScale: 1.22,
    restY: 5,
    restRot: 3,
  },
  impact: {
    spin: true,
    spinTurns: 1.5,
    wobble: 0,
    arc: 0.72,
    curve: 0,
    launchBack: 26,
    impactScale: 1.2,
    recoilY: -24,
    exitX: 16,
    exitY: 22,
    exitScale: 0.9,
    restY: 4,
    restRot: 2,
  },
  bloom: {
    spin: false,
    spinTurns: 0,
    wobble: 5,
    arc: 0.95,
    curve: 26,
    launchBack: 16,
    impactScale: 1.14,
    recoilY: -10,
    exitX: 0,
    exitY: -24,
    exitScale: 1.08,
    restY: 6,
    restRot: 4,
  },
  shine: {
    spin: false,
    spinTurns: 0,
    wobble: 3,
    arc: 0.65,
    curve: 10,
    launchBack: 14,
    impactScale: 1.18,
    recoilY: -14,
    exitX: 0,
    exitY: -20,
    exitScale: 1.12,
    restY: 7,
    restRot: 3,
  },
  orbit: {
    spin: false,
    spinTurns: 0,
    wobble: 4,
    arc: 0.6,
    curve: 70,
    launchBack: 20,
    impactScale: 1.12,
    recoilY: -6,
    exitX: 0,
    exitY: -10,
    exitScale: 0.96,
    restY: 5,
    restRot: 6,
  },
  bounce: {
    spin: true,
    spinTurns: 0.6,
    wobble: 0,
    arc: 1.35,
    curve: 0,
    launchBack: 22,
    impactScale: 1.2,
    recoilY: -34,
    exitX: 0,
    exitY: -36,
    exitScale: 0.95,
    restY: 12,
    restRot: 5,
  },
  shock: {
    spin: true,
    spinTurns: 1.1,
    wobble: 0,
    arc: 0.55,
    curve: 0,
    launchBack: 28,
    impactScale: 1.34,
    recoilY: -16,
    exitX: 14,
    exitY: 12,
    exitScale: 0.84,
    restY: 4,
    restRot: 1,
  },
  fire: {
    spin: false,
    spinTurns: 0,
    wobble: 6,
    arc: 1.4,
    curve: 0,
    launchBack: 24,
    impactScale: 1.18,
    recoilY: -18,
    exitX: 0,
    exitY: -48,
    exitScale: 0.9,
    restY: 9,
    restRot: 4,
  },
  rain: {
    spin: false,
    spinTurns: 0,
    wobble: 4,
    arc: 0.75,
    curve: 14,
    launchBack: 14,
    impactScale: 1.1,
    recoilY: 8,
    exitX: 0,
    exitY: 40,
    exitScale: 1.06,
    restY: 5,
    restRot: 2,
  },
  float: {
    spin: false,
    spinTurns: 0,
    wobble: 4,
    arc: 0.8,
    curve: 20,
    launchBack: 14,
    impactScale: 1.08,
    recoilY: -12,
    exitX: 0,
    exitY: -42,
    exitScale: 1.04,
    restY: 10,
    restRot: 4,
  },
  cloud: {
    spin: false,
    spinTurns: 0,
    wobble: 3,
    arc: 1,
    curve: 8,
    launchBack: 20,
    impactScale: 1.22,
    recoilY: -4,
    exitX: 0,
    exitY: -16,
    exitScale: 1.32,
    restY: 5,
    restRot: 3,
  },
  confetti: {
    spin: true,
    spinTurns: 1.45,
    wobble: 0,
    arc: 1.15,
    curve: 0,
    launchBack: 22,
    impactScale: 1.2,
    recoilY: -20,
    exitX: 10,
    exitY: -18,
    exitScale: 1.02,
    restY: 9,
    restRot: 6,
  },
};
const fragmentCount = (style: InteractionStyle) =>
  style === "orbit" ? 12 : style === "confetti" ? 18 : 14;
const spinStyle = (style: InteractionStyle) =>
  ["impact", "confetti", "orbit", "bounce"].includes(style);
const off = (x: number, y: number, scale = 1, angle = 0, exaggeration = 1) =>
  `translate(calc(-50% + ${x}px),calc(-50% + ${y}px)) rotate(${angle}deg) scale(${scale * exaggeration})`;
function hash(index: number, salt: number) {
  const value = Math.sin((index + 1) * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
}
function fragmentKeyframes(
  style: InteractionStyle,
  count: number,
  exaggeration: number,
  spread: number,
  orbitX: number,
  orbitY: number,
): Keyframe[][] {
  const at = (x: number, y: number, scale = 1, angle = 0) =>
    off(x, y, scale, angle, exaggeration);
  return Array.from({ length: count }, (_, index): Keyframe[] => {
    const angle =
        (index * Math.PI * 2) / count + (hash(index, 1) - 0.5) * 0.46,
      factor = 0.82 + hash(index, 2) * 0.44,
      x = Math.cos(angle) * orbitX * factor * spread,
      y = Math.sin(angle) * orbitY * factor * spread,
      turn = hash(index, 3) * 140,
      sway = (hash(index, 4) - 0.5) * 34;
    if (style === "rain")
      return [
        { opacity: 0, transform: at(x, -130, 0.6) },
        { opacity: 1, offset: 0.2, transform: at(x, -85) },
        { opacity: 0, transform: at(x + 15, 160, 0.5) },
      ];
    if (style === "orbit")
      return [
        { opacity: 0, transform: at(x, y, 0.5) },
        { opacity: 1, offset: 0.4, transform: at(-y, x, 0.92, 180) },
        { opacity: 0, transform: at(-x, -y, 0.22, 360) },
      ];
    if (style === "fire" || style === "float")
      return [
        { opacity: 0, transform: at(x * 0.3, 30, 0.3) },
        { opacity: 1, offset: 0.18, transform: at(x * 0.5, -15, 0.95) },
        {
          opacity: 0.85,
          offset: 0.6,
          transform: at(x * 0.72 + sway * 0.4, -95, 0.75, sway),
        },
        {
          opacity: 0,
          transform: at(
            x * 0.85 + sway,
            style === "fire" ? -205 : -190,
            0.45,
            sway * 1.6,
          ),
        },
      ];
    if (style === "cloud")
      return [
        { opacity: 0, transform: at(0, 0, 0) },
        { opacity: 0.9, offset: 0.2, transform: at(x * 0.4, y * 0.4, 1.25) },
        {
          opacity: 0.58,
          offset: 0.65,
          transform: at(x * 0.78, y * 0.78 - 30, 2, turn * 0.4),
        },
        { opacity: 0, transform: at(x, y - 56, 2.8, turn) },
      ];
    if (style === "shine")
      return [
        { opacity: 0, transform: at(0, 0, 0) },
        {
          opacity: 1,
          offset: 0.18,
          transform: at(x * 0.35, y * 0.35, 1.7, turn * 0.5),
        },
        {
          opacity: 0.9,
          offset: 0.52,
          transform: at(x * 0.8, y * 0.8 - 12, 1.1, 90 + turn * 0.5),
        },
        {
          opacity: 0,
          transform: at(x * 1.05, y * 1.05 - 26, 0.35, 180 + turn),
        },
      ];
    if (style === "bloom")
      return [
        { opacity: 0, transform: at(0, 0, 0) },
        {
          opacity: 1,
          offset: 0.14,
          transform: at(x * 0.3, y * 0.3, 1.1, 40),
        },
        {
          opacity: 0.9,
          offset: 0.58,
          transform: at(x * 0.62 - y * 0.24, y * 0.62 + x * 0.24, 1.18, 170),
        },
        {
          opacity: 0,
          transform: at(x * 1.1, y * 1.1 - 22, 0.35, 250 + turn * 0.4),
        },
      ];
    if (style === "splat")
      return [
        { opacity: 0, transform: at(0, 0, 0) },
        {
          opacity: 1,
          offset: 0.14,
          transform: at(x * 0.35, y * 0.35 - 18, 1, turn * 0.4),
        },
        {
          opacity: 0.85,
          offset: 0.6,
          transform: at(x * 0.85, y * 0.75 + 16, 0.75, 90 + turn * 0.5),
        },
        {
          opacity: 0,
          transform: at(x, y + 62, 0.32, 180 + turn * 0.6),
        },
      ];
    if (style === "bounce")
      return [
        { opacity: 0, transform: at(0, 0, 0) },
        {
          opacity: 1,
          offset: 0.16,
          transform: at(x * 0.35, y * 0.35 - 30, 1.06, turn * 0.4),
        },
        {
          opacity: 0.95,
          offset: 0.5,
          transform: at(x * 0.78, y * 0.78 - 8, 0.82, 90 + turn * 0.5),
        },
        {
          opacity: 0.8,
          offset: 0.72,
          transform: at(x * 0.92, y * 0.92, 0.66, 150 + turn * 0.6),
        },
        {
          opacity: 0,
          transform: at(x, y - 44, 0.35, 210 + turn * 0.7),
        },
      ];
    if (style === "shock")
      return [
        { opacity: 0, transform: at(0, 0, 0) },
        {
          opacity: 1,
          offset: 0.1,
          transform: at(x * 0.5 + sway * 0.5, y * 0.5 - sway * 0.5, 1.1, 80),
        },
        {
          opacity: 0.9,
          offset: 0.36,
          transform: at(x * 0.92 - sway * 0.5, y * 0.92 + sway * 0.5, 0.62, 20),
        },
        { opacity: 0, transform: at(x * 1.16, y * 1.16, 0.16, 120) },
      ];
    if (style === "confetti")
      return [
        { opacity: 0, transform: at(0, 0, 0) },
        {
          opacity: 1,
          offset: 0.14,
          transform: at(x * 0.42, y * 0.42 - 14, 1.05, turn),
        },
        {
          opacity: 0.9,
          offset: 0.62,
          transform: at(x * 0.92, y * 0.82, 0.8, 180 + turn * 1.4),
        },
        {
          opacity: 0,
          transform: at(x * 1.05, y + 82, 0.3, 360 + turn * 1.8),
        },
      ];
    return [
      { opacity: 0, transform: at(0, 0, 0) },
      {
        opacity: 1,
        offset: 0.12,
        transform: at(x * 0.5, y * 0.5, 1.1, 60),
      },
      {
        opacity: 0.78,
        offset: 0.52,
        transform: at(x * 0.95, y * 0.95, 0.65, 130),
      },
      { opacity: 0, transform: at(x * 1.1, y * 1.1 + 16, 0.25, 200) },
    ];
  });
}
export function effectMotion(
  style: InteractionStyle,
  dx: number,
  dy: number,
  particleLimit = Infinity,
  exaggeration = 1,
  enhanced = false,
  clock?: { impactAt: number; duration: number },
) {
  const p = profiles[style],
    spin = spinStyle(style),
    at = (x: number, y: number, scale = 1, angle = 0) =>
      off(x, y, scale, angle, exaggeration);
  const body: Keyframe[] = [
    { opacity: 0, transform: at(0, 0, 0.4) },
    {
      opacity: 1,
      offset: 0.3,
      transform: at(
        dx / 2,
        dy / 2 - (style === "fire" ? 200 : 130) * p.arc,
        1.3,
        spin ? 160 : -12,
      ),
    },
    {
      opacity: 1,
      offset: 0.5,
      transform: at(dx, dy, style === "shock" ? 3 : 2, spin ? 340 : 0),
    },
    {
      opacity: 1,
      offset: 0.68,
      transform: at(
        dx + (style === "shock" ? 14 : style === "bounce" ? -30 : 0),
        dy + p.recoilY * (style === "bounce" ? (70 / 34) * 1 : 1),
        style === "shine" ? 2.8 : 1.8,
        spin ? 390 : -6,
      ),
    },
    {
      opacity: 1,
      offset: 0.84,
      transform: at(
        dx + p.exitX * 0.4,
        dy - (style === "bounce" ? 44 : style === "float" ? 26 : 8),
        style === "shine" ? 2.35 : 1.72,
        spin ? 430 : -3,
      ),
    },
    {
      opacity: 0,
      transform: at(
        dx + p.exitX,
        dy + (style === "fire" || style === "float" ? -100 : p.exitY),
        style === "cloud" ? 4 : 2.4,
        spin ? 480 : 10,
      ),
    },
  ];
  const count = Math.min(particleLimit, fragmentCount(style));
  const fragments = fragmentKeyframes(
    style,
    count,
    exaggeration,
    1,
    125,
    95,
  );
  const distance = Math.hypot(dx, dy);
  const impactAt =
    clock?.impactAt ?? (enhanced ? 380 + Math.min(440, distance * 0.45) : 950);
  const fragmentDuration = enhanced ? 620 : 750;
  const duration = clock?.duration ?? (enhanced ? impactAt + 700 : 1900);
  if (enhanced) {
    const direction = dx < 0 ? -1 : 1;
    const arc = Math.min(210, Math.max(45, distance * 0.22)) * p.arc;
    const launchAt = 120 / duration;
    const hitAt = impactAt / duration;
    const spinDegrees = spin ? p.spinTurns * 360 : 0;
    const rotation = spin
      ? spinDegrees * direction
      : 30 * direction + p.wobble * direction;
    const rotationAt = (progress: number) =>
      spin
        ? rotation * progress
        : direction * p.wobble * Math.sin(progress * Math.PI * 2) +
          18 * direction * progress;
    const curve = (progress: number) =>
      Math.sin(progress * Math.PI) * p.curve * direction;
    body.splice(
      0,
      body.length,
      { offset: 0, opacity: 0, transform: at(0, 0, 0.42, -p.wobble * 0.8) },
      {
        offset: launchAt * 0.55,
        opacity: 1,
        transform: at(
          -direction * p.launchBack,
          12,
          0.78,
          -direction * (spin ? 22 : p.wobble * 1.6),
        ),
      },
      {
        offset: launchAt * 0.85,
        opacity: 1,
        transform: at(0, -3, 1.08, rotationAt(0)),
      },
      { offset: launchAt, opacity: 1, transform: at(0, 0, 1.12, 0) },
    );
    for (let i = 1; i <= 22; i++) {
      const t = i / 22;
      const progress = t ** 1.3;
      body.push({
        offset: launchAt + (hitAt - launchAt) * t,
        opacity: 1,
        transform: at(
          dx * progress + curve(progress),
          dy * progress - 4 * arc * progress * (1 - progress),
          1.12 + (spin ? 0.08 : 0.16) * Math.sin(progress * Math.PI),
          rotationAt(progress),
        ),
      });
    }
    const twist = rotation + 60 * direction;
    body.push(
      {
        offset: hitAt + 0.035,
        opacity: 1,
        transform:
          at(
            dx,
            dy + 6,
            1.18 + 0.42 * p.impactScale,
            rotation + 20 * direction,
          ) + " scale(1.22, .72)",
        easing: "cubic-bezier(.2,.8,.3,1)",
      },
      {
        offset: hitAt + 0.14,
        opacity: 1,
        transform: at(
          dx + direction * 10 * (style === "shock" ? 1.4 : 1),
          dy + p.recoilY,
          1.12,
          twist,
        ),
        easing: "cubic-bezier(.16,.84,.32,1)",
      },
      {
        offset: Math.min(0.96, hitAt + 0.2),
        opacity: 0.92,
        transform: at(
          dx + direction * p.exitX * 0.3,
          dy + p.recoilY * 0.55,
          1.08,
          twist + 18 * direction,
        ),
      },
      {
        offset: 1,
        opacity: 0,
        transform: at(
          dx + direction * p.exitX,
          dy + p.exitY,
          p.exitScale,
          twist + 46 * direction,
        ),
      },
    );
  }
  return {
    body,
    fragments,
    duration,
    impactAt,
    fragmentDuration,
    stagger: 24,
    ring: ringKeyframes(style, exaggeration),
    ringDuration: 540,
  };
}
function ringKeyframes(
  style: InteractionStyle,
  exaggeration: number,
): Keyframe[] {
  const reach =
    style === "shock" ? 3.1 : style === "impact" || style === "splat" ? 2.6 : 2.2;
  const start = Math.min(0.62, 0.36 + 0.04 * exaggeration);
  return [
    { opacity: 0, transform: `translate(-50%, -50%) scale(${start})` },
    {
      opacity: 0.75,
      offset: 0.22,
      transform: "translate(-50%, -50%) scale(1)",
    },
    {
      opacity: 0,
      transform: `translate(-50%, -50%) scale(${reach})`,
    },
  ];
}
export function bannerEffectMotion(
  style: InteractionStyle,
  duration: number,
  exaggeration = 1.25,
  spread = 1,
) {
  const p = profiles[style],
    spin = spinStyle(style),
    at = (x: number, y: number, scale = 1, angle = 0) =>
      off(x, y, scale, angle, exaggeration);
  const exit = Math.min(340, Math.max(190, duration * 0.14));
  const exitAt = duration - exit;
  const impactAt = Math.round(
    Math.min(360, Math.max(150, duration * 0.15)),
  );
  const settleAt = impactAt + Math.min(150, (exitAt - impactAt) * 0.24);
  const holdStart = settleAt;
  const holdEnd = exitAt;
  const stagger = 24;
  const fragmentDuration = Math.min(
    1400,
    Math.max(
      320,
      Math.round(holdEnd - impactAt - 3 * stagger - Math.min(160, exit * 0.5)),
    ),
  );
  const o = (t: number) => Math.max(0, Math.min(1, t / duration));
  const impactOffset = o(impactAt),
    settleOffset = o(settleAt),
    holdEndOffset = o(holdEnd);
  const holdPose = (u: number, angle = 0, scale = 1) => {
    const phase = u * Math.PI * 2;
    const x =
      Math.cos(phase) * (style === "orbit" ? 26 : 7 + p.curve * 0.25);
    const drift =
      style === "fire" || style === "float"
        ? -u * 12
        : style === "rain"
          ? u * 14
          : 0;
    const y = Math.sin(phase) * p.restY + drift;
    const rot = Math.sin(phase) * p.restRot;
    const breathe = 1 + Math.sin(phase + 0.6) * 0.035;
    return at(x, y, scale * breathe, angle + rot);
  };
  const body: Keyframe[] = [
    { offset: 0, opacity: 0, transform: at(0, 26, 0.35, -18) },
    { offset: o(70), opacity: 1, transform: at(0, 8, 0.86, -8) },
    {
      offset: impactOffset,
      opacity: 1,
      transform: at(0, 0, 1.12 + 0.14 * p.impactScale, 6),
    },
    {
      offset: settleOffset,
      opacity: 1,
      transform: at(0, -4, 1.03, 0),
      easing: "cubic-bezier(.2,.8,.3,1)",
    },
  ];
  [0.2, 0.48, 0.74, 0.92].forEach((u) => {
    body.push({
      offset: o(holdStart + (holdEnd - holdStart) * u),
      opacity: 1,
      transform: holdPose(u),
    });
  });
  body.push(
    {
      offset: holdEndOffset,
      opacity: 1,
      transform: holdPose(1, 0, 1.01),
    },
    {
      offset: o(exitAt + exit * 0.45),
      opacity: 1,
      transform: at(
        p.exitX * 0.25,
        p.exitY * 0.18 - 6,
        0.99,
        (spin ? 10 : p.wobble) * 0.6,
      ),
      easing: "cubic-bezier(.4,0,.7,1)",
    },
    {
      offset: 1,
      opacity: 0,
      transform: at(
        p.exitX,
        p.exitY,
        0.78 + 0.12 * p.exitScale,
        (spin ? 22 : p.wobble * 1.6) * (style === "bounce" ? 0.4 : 1),
      ),
    },
  );
  const count = 14;
  const fragments = fragmentKeyframes(
    style,
    count,
    exaggeration,
    spread,
    190,
    150,
  );
  return {
    body,
    fragments,
    duration,
    impactAt,
    fragmentDuration,
    stagger,
    exitAt,
    ring: ringKeyframes(style, exaggeration),
    ringDuration: Math.min(760, Math.max(420, fragmentDuration * 0.8)),
  };
}

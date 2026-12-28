export function effectGesture(
  kind: "damage" | "block" | "heal" | "status",
  dx: number,
): Keyframe[] {
  const direction = Math.sign(dx) || 1;
  // Contact pose starts at 28%, then holds through the projectile's arrival.
  const attack = kind === "damage";
  return [
    { transform: "none", offset: 0 },
    {
      transform: attack
        ? `translateX(${-direction * 7}px) rotate(${-direction * 5}deg)`
        : "translateY(3px) scale(.98)",
      offset: 0.22,
      easing: "cubic-bezier(.4,0,.9,.5)",
    },
    {
      transform: attack
        ? `translateX(${direction * 18}px) rotate(${direction * 4}deg)`
        : "translateY(-5px) scale(1.05)",
      offset: 0.35,
    },
    {
      transform: attack ? `translateX(${direction * 14}px)` : "translateY(-4px)",
      offset: 0.62,
      easing: "cubic-bezier(.2,.7,.2,1)",
    },
    { transform: "none", offset: 1 },
  ];
}

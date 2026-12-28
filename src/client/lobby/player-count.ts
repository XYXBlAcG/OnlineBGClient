export function playerCount(min: number, max: number) {
  return min === max ? `${min} 人` : `${min}–${max} 人`;
}

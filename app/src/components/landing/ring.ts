/** Geometry of the hero card ring (see useRingRail in Hero.tsx). Pure, so it is unit-tested. */

export const RAIL_GAP = 18;
export const CARD_MIN_W = 164;
export const CARD_MAX_W = 220;

/**
 * Cards sit on a shallow arch that follows their place on screen, not their index: a card
 * near the centre is short and low (176px, 40px down), one toward either side grows to
 * 256px and rises to the top. `u` is the distance from the centre in card slots; at rest
 * the eight cards sit at u = ±0.5, ±1.5, ±2.5, ±3.5.
 */
export function archAt(u: number) {
  const t = Math.min(1, Math.max(0, (Math.abs(u) - 0.5) / 3));
  return { lift: 40 * (1 - t ** 1.6), h: 176 + 80 * t ** 1.5 };
}

/**
 * Slot pitch `s` and card width `w` for a rail `vw` wide. A ring of eight must be at least
 * one slot wider than the screen so a card wraps from one end to the other out of sight;
 * past 238px of pitch the cards stop growing and the gaps widen instead.
 */
export function ringGeometry(vw: number) {
  const s = Math.max(CARD_MIN_W + RAIL_GAP, (vw + 60) / 7);
  return { s, w: Math.min(CARD_MAX_W, s - RAIL_GAP) };
}

/** Where card `i` of `n` sits (px from the rail's centre) for a rail turned by `offset` px. */
export function ringX(i: number, n: number, offset: number, s: number) {
  const len = n * s;
  const x = ((((i - (n - 1) / 2) * s - offset + len / 2) % len) + len) % len;
  return x - len / 2;
}

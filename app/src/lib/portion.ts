/** Share of a position a trader can sell in one tap. */
export const SELL_PORTIONS = [25, 50, 100] as const;
export type SellPortion = (typeof SELL_PORTIONS)[number];

/** Raw token amount for a portion of a position, rounded down (100% is the exact balance). */
export function sellPortion(raw: bigint, percent: SellPortion): bigint {
  return percent === 100 ? raw : (raw * BigInt(percent)) / 100n;
}

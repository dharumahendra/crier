import type { Side } from "@crier/core";

/**
 * The side the wallet already holds that a buy of `side` would bet against.
 * Buying both sides hedges and pays the 2% swap fee twice; selling is usually cheaper.
 */
export function opposingHolding(
  side: Side,
  position: { yesRaw: bigint; noRaw: bigint } | null | undefined,
): { side: Side; raw: bigint } | null {
  if (!position) return null;
  const other: Side = side === "yes" ? "no" : "yes";
  const raw = other === "yes" ? position.yesRaw : position.noRaw;
  return raw > 0n ? { side: other, raw } : null;
}

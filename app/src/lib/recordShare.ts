import type { CallerScore } from "@crier/core";

/** Ready-to-post text for a caller sharing their record (the link is added by the share target). */
export function recordShareText(s: CallerScore): string {
  if (s.hitRate === null) return "My price calls on Crier settle on-chain from Pyth. Back me or fade me";
  const edge = s.edgePts !== null && s.edgePts > 0 ? `, +${Math.round(s.edgePts)} pts over the market` : "";
  return `${s.won}–${s.lost} on Crier: ${Math.round(s.hitRate * 100)}% hit${edge}. Every call settled by Pyth on Solana. Fade me if you dare`;
}

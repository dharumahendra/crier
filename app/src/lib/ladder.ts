/** D3: a ladder is 2–4 ordinary calls on one asset and expiry, at stepped targets. */
export const LADDER_MAX = 4;
export const LADDER_MIN = 2;

const round = (t: number) => (t >= 1000 ? Math.round(t / 50) * 50 : Number(t.toFixed(2)));

/**
 * Rungs from the nearest target outward, `stepPct` apart, in the call's direction:
 * "above" climbs (each rung harder), "below" descends. The first rung is the target picked.
 */
export function ladderTargets(target: number, direction: "above" | "below", rungs: number, stepPct: number): number[] {
  const n = Math.max(LADDER_MIN, Math.min(LADDER_MAX, Math.floor(rungs)));
  const sign = direction === "above" ? 1 : -1;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = round(target * (1 + (sign * stepPct * i) / 100));
    if (t > 0 && !out.includes(t)) out.push(t);
  }
  return out;
}

type LadderCall = { address: string; caller: string; asset: string | null; direction: string; endTs: number; target: number };

/** A ladder links 2–4 calls by one caller with the same asset, direction and expiry, distinct targets. */
export function validateLadder(calls: (LadderCall | null)[], wallet: string): { ok: true } | { ok: false; error: string } {
  if (calls.length < LADDER_MIN || calls.length > LADDER_MAX) return { ok: false, error: `A ladder has ${LADDER_MIN}–${LADDER_MAX} calls.` };
  if (calls.some((c) => !c)) return { ok: false, error: "Call not found yet. Try again in a few seconds." };
  const cs = calls as LadderCall[];
  if (new Set(cs.map((c) => c.address)).size !== cs.length) return { ok: false, error: "Same call twice." };
  if (cs.some((c) => c.caller !== wallet)) return { ok: false, error: "Only the caller can link their calls." };
  const [a] = cs;
  if (cs.some((c) => c.asset !== a.asset || c.direction !== a.direction || c.endTs !== a.endTs))
    return { ok: false, error: "Ladder calls need the same asset, direction and expiry." };
  if (new Set(cs.map((c) => c.target)).size !== cs.length) return { ok: false, error: "Each rung needs its own target." };
  return { ok: true };
}

/** Rungs ordered from the easiest target to the hardest. */
export function orderRungs<T extends { target: number; direction: string }>(calls: T[]): T[] {
  return [...calls].sort((x, y) => (x.direction === "above" ? x.target - y.target : y.target - x.target));
}

/** Every rung must be inside create_call's ±band around spot. */
export function rungsInBand(targets: number[], spot: number, band = 0.5): boolean {
  return targets.every((t) => t > spot * (1 - band) && t < spot * (1 + band) && t !== spot);
}

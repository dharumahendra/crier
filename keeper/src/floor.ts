/** Below this keeper balance (SOL) no new copies run; settles still do, since they refund rent. */
export const VAULT_MIN_SOL_DEFAULT = 1;

export function copiesAllowed(keeperLamports: number, floorSol: number): boolean {
  const floor = Number.isFinite(floorSol) && floorSol >= 0 ? floorSol : VAULT_MIN_SOL_DEFAULT;
  return keeperLamports >= floor * 1e9;
}

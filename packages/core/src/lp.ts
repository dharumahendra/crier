import { BorshAccountsCoder, type Idl } from "@anchor-lang/core";
import pmAmmIdlJson from "./idl/pm_amm.json";

const coder = new BorshAccountsCoder(pmAmmIdlJson as unknown as Idl);
const big = (v: { toString(): string }) => BigInt(v.toString());

/**
 * Whether an LP position still has YES/NO to claim (claim_lp_residuals).
 * The position account is never closed, so its existence is not enough:
 * something is owed if reserves are not yet accrued to end_ts, the market's
 * per-share accumulators moved past the position's checkpoints, or entry
 * excess is unclaimed.
 */
export function lpHasPending(lpData: Buffer | Uint8Array, marketData: Buffer | Uint8Array): boolean {
  const lp = coder.decode("LpPosition", Buffer.from(lpData));
  const m = coder.decode("Market", Buffer.from(marketData));
  if (big(lp.shares) === 0n && big(lp.excess_yes) === 0n && big(lp.excess_no) === 0n) return false;
  if (big(lp.excess_yes) > 0n || big(lp.excess_no) > 0n) return true;
  if (big(lp.shares) > 0n && Number(m.last_accrual_ts.toString()) < Number(m.end_ts.toString())) return true;
  return big(m.cum_yes_per_share) > big(lp.yes_per_share_checkpoint) || big(m.cum_no_per_share) > big(lp.no_per_share_checkpoint);
}

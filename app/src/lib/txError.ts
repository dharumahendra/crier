import { mapAnchorError } from "@pm-amm/sdk";
import { SendTransactionError } from "@solana/web3.js";

/** Collect message + program logs so pm-AMM / Crier error names can be matched. */
export function errorText(e: unknown): string {
  const parts: string[] = [];
  if (e instanceof Error) parts.push(e.message);
  else parts.push(String(e));
  if (e instanceof SendTransactionError && e.logs) parts.push(...e.logs);
  const logs = (e as { logs?: string[] })?.logs;
  if (Array.isArray(logs)) parts.push(...logs);
  return parts.join("\n");
}

export function isSlippage(e: unknown): boolean {
  const t = errorText(e);
  return mapAnchorError(t)?.name === "SlippageExceeded" || /SlippageExceeded|0x1777\b/.test(t);
}

const FRIENDLY: Record<string, string> = {
  SlippageExceeded: "The price moved before your trade landed. Check the new quote and try again.",
  MarketExpired: "This call has ended, so trading is closed.",
  MarketResolved: "This call is already settled.",
  MarketNotExpired: "This call has not ended yet.",
  InsufficientFunds: "Not enough mUSDC for this trade.",
};

/** One readable sentence for the UI; never a raw stack. */
export function friendlyError(e: unknown): string {
  const t = errorText(e);
  if (/User rejected|rejected the request/i.test(t)) return "You cancelled the transaction in your wallet.";
  if (/insufficient lamports|Attempt to debit an account but found no record of a prior credit/i.test(t))
    return "Not enough devnet SOL to pay the fee. Use 'Get more test funds' in the wallet menu.";
  if (/insufficient funds/i.test(t)) return "Not enough mUSDC for this trade.";
  if (/429|Too Many Requests/i.test(t)) return "Solana devnet is busy. Try again in a few seconds.";
  if (/block height exceeded|expired/i.test(t)) return "The network was slow and the transaction expired. Try again.";
  const pm = mapAnchorError(t);
  if (pm) return FRIENDLY[pm.name] ?? `pm-AMM refused the trade (${pm.name}).`;
  const crier = t.match(/Error Code: (\w+)\. Error Number: \d+\. Error Message: ([^\n.]+)/);
  if (crier) return `${crier[2]}.`;
  // Unrecognised: keep the whole text (logs included) in the console for support.
  if (typeof console !== "undefined") console.error(t);
  // web3.js puts the reason on a "Message:" line after "Simulation failed.".
  const reason = t.match(/^Message: (.+)$/m)?.[1]?.trim();
  if (reason) return reason.replace(/^Transaction simulation failed: /, "Simulation failed: ");
  return e instanceof Error ? e.message.split("\n")[0] : "Something went wrong. Try again.";
}

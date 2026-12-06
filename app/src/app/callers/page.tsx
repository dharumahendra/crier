import type { Metadata } from "next";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { callerAuthorityUsdc, tokenAmount, toUsdc } from "@crier/core";
import { getSnapshot, withRpc } from "@/lib/server/chain";
import { cached } from "@/lib/server/cache";
import { HOUSE_CALLER } from "@/lib/env";

export const metadata: Metadata = { title: "Callers" };
export const dynamic = "force-dynamic";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export default async function CallersPage() {
  const snap = await getSnapshot().catch(() => null);
  if (!snap) return <p className="pt-8 text-fade-deep">Could not read devnet right now. Reload in a minute.</p>;
  const callers = Object.values(snap.callers);
  const earned = await cached("caller-fees", 60_000, async () => {
    const infos = await withRpc((c) => c.getMultipleAccountsInfo(callers.map((r) => callerAuthorityUsdc(new PublicKey(r.caller)))));
    return Object.fromEntries(
      callers.map((r, i) => [r.caller, toUsdc(tokenAmount(infos[i]?.data) ?? 0n) + toUsdc(BigInt(r.feesWithdrawn))]),
    );
  }).catch(() => ({}) as Record<string, number>);
  const rows = callers
    .map((r) => ({ ...r, earned: earned[r.caller] ?? 0, settled: r.callsWon + r.callsLost }))
    .sort((a, b) => b.callsWon - a.callsWon || (b.winRate ?? 0) - (a.winRate ?? 0) || b.earned - a.earned);

  return (
    <div className="pt-4">
      <h1 className="font-display text-6xl font-black leading-[0.9] tracking-tight">Callers</h1>
      <p className="mt-3 max-w-xl text-ink-soft">
        Every record here is kept by the Crier program on Solana. A call counts once Pyth settles it; calls settled by the
        admin after a missed price window are not counted.
      </p>
      {rows.length === 0 ? (
        <p className="mt-8 text-ink-soft">
          Nobody has made a call yet.{" "}
          <Link href="/new" className="font-semibold text-back underline underline-offset-4">
            Be the first
          </Link>
          .
        </p>
      ) : (
        <table className="mt-8 w-full text-left text-sm" data-testid="leaderboard">
          <thead className="text-ink-soft">
            <tr className="border-b border-rule">
              <th className="py-2 font-medium">Caller</th>
              <th className="py-2 text-right font-medium">Hit–missed</th>
              <th className="py-2 text-right font-medium">Hit rate</th>
              <th className="hidden py-2 text-right font-medium sm:table-cell">Open</th>
              <th className="py-2 text-right font-medium">Earned (mUSDC)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.caller} className="border-b border-rule/60">
                <td className="py-3">
                  <Link href={`/u/${r.caller}`} className="font-display text-2xl font-extrabold hover:underline">
                    {r.caller === HOUSE_CALLER ? "Crier house" : short(r.caller)}
                  </Link>
                </td>
                <td className="py-3 text-right tabular-nums">
                  {r.callsWon}–{r.callsLost}
                </td>
                <td className="py-3 text-right tabular-nums">{r.settled > 0 && r.winRate != null ? `${Math.round(r.winRate * 100)}%` : "–"}</td>
                <td className="hidden py-3 text-right tabular-nums sm:table-cell">{r.openCalls}</td>
                <td className="py-3 text-right tabular-nums">{r.earned.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

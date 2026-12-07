import type { Metadata } from "next";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { callerAuthorityUsdc, tokenAmount, toUsdc } from "@crier/core";
import { getSnapshot, withRpc } from "@/lib/server/chain";
import { cached } from "@/lib/server/cache";
import { HOUSE_CALLER } from "@/lib/env";
import { ArrowRight, ArrowUpRight, Kicker } from "@/components/ui";
import { AutoRefresh } from "@/components/AutoRefresh";

export const metadata: Metadata = { title: "Callers" };
export const dynamic = "force-dynamic";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export default async function CallersPage() {
  const snap = await getSnapshot().catch(() => null);
  if (!snap)
    return (
      <div className="wrap py-20">
        <AutoRefresh intervalMs={15_000} />
        <p className="text-rust">Could not read devnet right now. Retrying…</p>
      </div>
    );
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
    <div className="wrap pt-8 pb-20 md:pt-12">
      <AutoRefresh intervalMs={15_000} />
      <Kicker n="callers">Ranked by calls that hit</Kicker>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
        <h1 className="display text-[80px] md:text-[150px]">Callers</h1>
        <p className="max-w-md text-[17px] leading-relaxed text-ink-soft">
          Every record here is kept by the Crier program on Solana. A call counts once Pyth settles it; calls settled by the admin
          after a missed price window are not counted.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="mt-12 text-[17px] text-ink-soft">
          Nobody has made a call yet.{" "}
          <Link href="/new" className="inline-flex items-center gap-1 font-semibold text-ink underline underline-offset-4">
            Be the first <ArrowRight className="h-4 w-4" />
          </Link>
        </p>
      ) : (
        <table className="mt-12 w-full text-left" data-testid="leaderboard">
          <thead className="font-mono text-[12px] text-muted">
            <tr className="border-b border-ink">
              <th className="w-12 py-3 font-normal">#</th>
              <th className="py-3 font-normal">Caller</th>
              <th className="py-3 text-right font-normal">Hit–missed</th>
              <th className="py-3 text-right font-normal">Hit rate</th>
              <th className="hidden py-3 text-right font-normal sm:table-cell">Open</th>
              <th className="hidden py-3 text-right font-normal sm:table-cell">Earned (mUSDC)</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.caller} className="group border-b border-rule">
                <td className="num py-5 text-[15px] text-muted">{String(i + 1).padStart(2, "0")}</td>
                <td className="py-5">
                  <Link href={`/u/${r.caller}`} className="display text-[28px] group-hover:text-accent sm:text-[40px]">
                    {r.caller === HOUSE_CALLER ? "Crier house" : short(r.caller)}
                  </Link>
                </td>
                <td className="num py-5 text-right text-[17px]">
                  {r.callsWon}–{r.callsLost}
                </td>
                <td className="num py-5 text-right text-[17px] font-bold">
                  {r.settled > 0 && r.winRate != null ? `${Math.round(r.winRate * 100)}%` : "–"}
                </td>
                <td className="num hidden py-5 text-right text-[17px] sm:table-cell">{r.openCalls}</td>
                <td className="num hidden py-5 text-right text-[17px] sm:table-cell">{r.earned.toFixed(2)}</td>
                <td className="py-5 text-right">
                  <Link href={`/u/${r.caller}`} aria-label="Open profile">
                    <ArrowUpRight className="ml-auto h-5 w-5 transition-transform group-hover:rotate-45 group-hover:text-accent" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

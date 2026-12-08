import type { Metadata } from "next";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { callerAuthorityUsdc, callerScore, tokenAmount, toUsdc } from "@crier/core";
import { CONTRARIAN_HELP, EDGE_HELP, fmtEdge, ResultDots } from "@/components/Score";
import { getSnapshot, withRpc } from "@/lib/server/chain";
import { cached } from "@/lib/server/cache";
import { HOUSE_CALLER } from "@/lib/env";
import { ArrowRight, ArrowUpRight, Kicker } from "@/components/ui";
import { AutoRefresh } from "@/components/AutoRefresh";
import { FollowButton } from "@/components/Follow";
import { getKv } from "@/lib/server/kv";
import { followerCounts } from "@/lib/server/follow";

export const metadata: Metadata = { title: "Callers" };
export const dynamic = "force-dynamic";

const short = (a: string) => `${a.slice(0, 4)}â€¦${a.slice(-4)}`;

const SORTS = {
  wins: "Hitâ€“missed",
  edge: "Edge",
  contrarian: "Contrarian",
} as const;
type Sort = keyof typeof SORTS;

export default async function CallersPage({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const { sort: sortParam } = await searchParams;
  const sort: Sort = sortParam && sortParam in SORTS ? (sortParam as Sort) : "wins";
  const snap = await getSnapshot().catch(() => null);
  if (!snap)
    return (
      <div className="wrap py-20">
        <AutoRefresh intervalMs={15_000} />
        <p className="text-rust">Could not read devnet right now. Retryingâ€¦</p>
      </div>
    );
  const callers = Object.values(snap.callers);
  const earned = await cached("caller-fees", 60_000, async () => {
    const infos = await withRpc((c) => c.getMultipleAccountsInfo(callers.map((r) => callerAuthorityUsdc(new PublicKey(r.caller)))));
    return Object.fromEntries(
      callers.map((r, i) => [r.caller, toUsdc(tokenAmount(infos[i]?.data) ?? 0n) + toUsdc(BigInt(r.feesWithdrawn))]),
    );
  }).catch(() => ({}) as Record<string, number>);
  const fans = await followerCounts(getKv(), callers.map((r) => r.caller)).catch(() => ({}) as Record<string, number>);
  const byWins = (a: Row, b: Row) => b.callsWon - a.callsWon || (b.winRate ?? 0) - (a.winRate ?? 0) || b.earned - a.earned;
  type Row = (typeof callers)[number] & { earned: number; settled: number; score: ReturnType<typeof callerScore> };
  const rows: Row[] = callers
    .map((r) => ({ ...r, earned: earned[r.caller] ?? 0, settled: r.callsWon + r.callsLost, score: callerScore(r.caller, snap.calls) }))
    .sort((a, b) => {
      if (sort === "edge") return (b.score.edgePts ?? -Infinity) - (a.score.edgePts ?? -Infinity) || byWins(a, b);
      if (sort === "contrarian") return b.score.contrarian - a.score.contrarian || byWins(a, b);
      return byWins(a, b);
    });
  const sortHead = (key: Sort, help?: string) => (
    <Link
      href={key === "wins" ? "/callers" : `/callers?sort=${key}`}
      title={help}
      scroll={false}
      className={`underline-offset-[6px] hover:text-ink ${sort === key ? "text-ink underline decoration-accent decoration-[3px]" : ""}`}
    >
      {SORTS[key]}
    </Link>
  );

  return (
    <div className="wrap pt-8 pb-20 md:pt-12">
      <AutoRefresh intervalMs={15_000} />
      <Kicker n="callers">Ranked by calls that hit</Kicker>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
        <h1 className="display text-[80px] md:text-[150px]">Callers</h1>
        <p className="max-w-md text-[17px] leading-relaxed text-ink-soft">
          Every record here is kept by the Crier program on Solana. A call counts once Pyth settles it. A few early calls settled by
          the admin before resolution became fully trustless are not counted.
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
              <th className="py-3 text-right font-normal">{sortHead("wins")}</th>
              <th className="py-3 text-right font-normal">Hit rate</th>
              <th className="hidden py-3 text-right font-normal md:table-cell">{sortHead("edge", EDGE_HELP)}</th>
              <th className="hidden py-3 text-right font-normal lg:table-cell">{sortHead("contrarian", CONTRARIAN_HELP)}</th>
              <th className="hidden py-3 pl-6 font-normal xl:table-cell">Last 10</th>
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
                  <div className="mt-1 flex items-center gap-3">
                    <span className="num text-[13px] text-muted" data-testid="follower-count">
                      {fans[r.caller] ?? 0} {(fans[r.caller] ?? 0) === 1 ? "follower" : "followers"}
                    </span>
                    <FollowButton caller={r.caller} size="sm" />
                  </div>
                </td>
                <td className="num py-5 text-right text-[17px]">
                  {r.callsWon}â€“{r.callsLost}
                </td>
                <td className="num py-5 text-right text-[17px] font-bold">
                  {r.settled > 0 && r.winRate != null ? `${Math.round(r.winRate * 100)}%` : "â€“"}
                </td>
                <td className="num hidden py-5 text-right text-[17px] md:table-cell" data-testid="edge">
                  {fmtEdge(r.score.edgePts)}
                </td>
                <td className="num hidden py-5 text-right text-[17px] lg:table-cell">{r.score.contrarian}</td>
                <td className="hidden py-5 pl-6 xl:table-cell">
                  <ResultDots score={r.score} />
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

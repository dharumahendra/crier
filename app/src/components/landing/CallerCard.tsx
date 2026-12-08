"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { callerAuthorityUsdc, tokenAmount, toUsdc, type CallView, type CallerRecord } from "@crier/core";
import { callerName } from "@/components/CallRow";
import { compactUsd, shortAddr } from "@/components/format";
import { tapeAge } from "@/lib/tape";
import type { CallerTrade } from "@/lib/landing";
import { useActiveWallet } from "@/wallet/WalletContext";
import { Trophy } from "./Board";
import { initials } from "./data";

/** The top caller's public record: what every caller gets on-chain. */
export function CallerCard({
  rec,
  calls,
  rank,
  volume,
  fees,
  recent,
  now,
}: {
  rec: CallerRecord;
  calls: CallView[];
  rank?: number;
  volume: number | null;
  fees?: number[];
  recent?: CallerTrade[];
  now: number;
}) {
  const { connection, publicKey } = useActiveWallet();
  const [vault, setVault] = useState<number | null>(null);
  useEffect(() => {
    connection
      .getAccountInfo(callerAuthorityUsdc(new PublicKey(rec.caller)))
      .then((i) => setVault(toUsdc(tokenAmount(i?.data) ?? 0n)))
      .catch(() => setVault(null));
  }, [connection, rec.caller]);

  const name = callerName(rec.caller);
  const mine = calls.filter((c) => c.caller === rec.caller);
  const since = mine.length ? Math.min(...mine.map((c) => c.createdTs)) : null;
  // Last ten settled calls, oldest first: green won, red lost.
  const streak = mine
    .filter((c) => c.phase === "resolved" && !c.adminResolved)
    .sort((a, b) => a.endTs - b.endTs)
    .slice(-10)
    // YES is "the call came true" whatever its direction.
    .map((c) => c.outcome === "yes");
  const settled = rec.callsWon + rec.callsLost;
  const max = Math.max(0.0001, ...(fees ?? [0]));
  const total14 = (fees ?? []).reduce((s, v) => s + v, 0);
  const owner = publicKey?.toBase58() === rec.caller;

  return (
    <div>
      <div className="rounded-[32px] bg-ink p-6 text-paper sm:p-8">
        <div className="flex items-center gap-4">
          <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full bg-paper font-display text-[20px] font-extrabold text-ink">
            {initials(name)}
            <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-accent" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="display truncate text-[28px] tracking-[-0.05em]">{name}</p>
            <p className="font-mono text-[12px] text-paper/60" suppressHydrationWarning>
              {shortAddr(rec.caller)}
              {since && <> · since {new Date(since * 1000).toLocaleDateString("en-US", { month: "short", year: "numeric" })}</>}
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-4">
          {rank !== undefined ? (
            <span className="flex items-center gap-1.5 rounded-full bg-char px-3 py-1.5 font-mono text-[11px] tracking-[0.14em] uppercase">
              <Trophy className="h-3.5 w-3.5 text-accent" /> #{rank} this season
            </span>
          ) : (
            <span className="font-mono text-[11px] tracking-[0.14em] text-paper/50 uppercase">Last {streak.length} settled</span>
          )}
          <span className="flex gap-1.5" aria-label={`Last ${streak.length} settled calls`}>
            {streak.map((w, i) => (
              <span key={i} className={`h-2.5 w-2.5 rounded-full ${w ? "bg-[#3ddc97]" : "bg-[#ff6b6b]"}`} title={w ? "Won" : "Lost"} />
            ))}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3">
          {[
            ["Record", `${rec.callsWon}–${rec.callsLost}`],
            ["Hit rate", settled > 0 && rec.winRate != null ? `${Math.round(rec.winRate * 100)}%` : "–"],
            ["Volume", volume === null ? "…" : compactUsd(volume)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-char p-4">
              <p className="text-[13px] text-paper/60">{k}</p>
              <p className="display mt-3 text-[26px] tracking-[-0.05em] sm:text-[32px]">{v}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex items-center justify-between font-mono text-[11px] tracking-[0.14em] text-paper/50 uppercase">
          <span>Fees · last 14 days</span>
          <span className="text-[#3ddc97]">+{total14.toFixed(2)}</span>
        </div>
        <div className="mt-3 flex h-[64px] items-end gap-1.5" aria-hidden>
          {(fees ?? Array(14).fill(0)).map((v, i, a) => (
            <span
              key={i}
              className={`bar flex-1 rounded-t-[3px] ${i === a.length - 1 ? "bg-accent" : "bg-white/20"}`}
              style={{ height: `${Math.max(8, (v / max) * 100)}%` }}
            />
          ))}
        </div>

        <div className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-accent p-5">
          <div>
            <p className="text-[13px] text-paper/70">Fees waiting in the caller vault</p>
            <p className="num mt-1 text-[24px] font-bold text-accent sm:text-[28px]">{vault === null ? "…" : `${vault.toFixed(2)} mUSDC`}</p>
          </div>
          <Link href={`/u/${rec.caller}`} className="press shrink-0 rounded-full bg-accent px-5 py-2.5 text-[15px] font-semibold text-ink hover:bg-accent-deep">
            {owner ? "Withdraw" : "Profile"}
          </Link>
        </div>
      </div>

      {recent && recent.length > 0 && (
        <ul className="mt-2 border-t-2 border-ink">
          {recent.map((t) => (
            <li key={t.signature + t.label} className="flex items-center gap-3 border-b border-rule py-3 text-[14px]">
              <span
                className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.12em] uppercase ${t.side === "back" ? "bg-accent text-ink" : "bg-fade text-ink"}`}
              >
                {t.side === "back" ? "↑ Back" : "↓ Fade"}
              </span>
              <span className="min-w-0 truncate">
                {callerName(t.trader)} {t.label.toLowerCase().replace(/^back$/, "backed").replace(/^fade$/, "faded")} {Math.round(t.usdc).toLocaleString("en-US")} mUSDC
              </span>
              <span className="num ml-auto shrink-0 text-[12px] text-ok" title="1% creator fee, 80% of it to the caller">
                +{t.toCaller.toFixed(2)} to caller
              </span>
              {t.blockTime !== null && (
                <span className="num w-8 shrink-0 text-right text-[11px] text-muted" suppressHydrationWarning>
                  {tapeAge(t.blockTime, now)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

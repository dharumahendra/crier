"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PublicKey, type AccountInfo } from "@solana/web3.js";
import { deriveLpPosition } from "@pm-amm/sdk";
import {
  PM_AMM_PROGRAM_ID,
  buildLpExitIxs,
  buildWithdrawFeesIxs,
  callerAuthorityUsdc,
  decodeMarket,
  lpHasPending,
  sortFeed,
  tokenAmount,
  toUsdc,
  type CallView,
  type CallerRecord,
} from "@crier/core";
import { getClients } from "@/lib/clients";
import { friendlyError } from "@/lib/txError";
import { explorerTx } from "@/lib/env";
import { useActiveWallet } from "@/wallet/WalletContext";
import { CallRow } from "@/components/CallRow";
import { useNow, useSnapshot } from "@/components/hooks";
import { mUsdc, shortAddr } from "@/components/format";

function Stat({ value, label, testId }: { value: string; label: string; testId?: string }) {
  return (
    <div>
      <p className="font-display text-5xl font-black leading-none" data-testid={testId}>
        {value}
      </p>
      <p className="mt-1 text-sm text-ink-soft">{label}</p>
    </div>
  );
}

export function ProfileClient({
  caller,
  initialCalls,
  initialRecord,
  treasury,
  feeSplitBps,
}: {
  caller: string;
  initialCalls: CallView[];
  initialRecord: CallerRecord | null;
  treasury: string | null;
  feeSplitBps: number;
}) {
  const wallet = useActiveWallet();
  const now = useNow();
  const { data, reload } = useSnapshot(30_000);
  const calls = sortFeed(data ? data.calls.filter((c) => c.caller === caller) : initialCalls);
  const rec = data?.callers[caller] ?? initialRecord;
  const isMe = wallet.publicKey?.toBase58() === caller;
  const [fees, setFees] = useState<bigint | null>(null);
  const [lpMarkets, setLpMarkets] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);

  const loadFees = useCallback(async () => {
    const info = await wallet.connection.getAccountInfo(callerAuthorityUsdc(new PublicKey(caller))).catch(() => null);
    setFees(tokenAmount(info?.data) ?? 0n);
  }, [wallet.connection, caller]);

  // Settled calls where the caller still has a liquidity position to collect.
  const resolvedKey = calls.filter((c) => c.phase === "resolved").map((c) => c.market).join(",");
  const loadLp = useCallback(async () => {
    if (!isMe || !resolvedKey) return setLpMarkets([]);
    const markets = resolvedKey.split(",");
    const owner = new PublicKey(caller);
    const lpKeys = markets.map((m) => deriveLpPosition(PM_AMM_PROGRAM_ID, new PublicKey(m), owner));
    const infos = await wallet.connection
      .getMultipleAccountsInfo([...markets.map((m) => new PublicKey(m)), ...lpKeys])
      .catch(() => [] as (AccountInfo<Buffer> | null)[]);
    // The position account stays open after collecting, so check what is still owed.
    setLpMarkets(
      markets.filter((_, i) => {
        const market = infos[i];
        const lp = infos[markets.length + i];
        return !!market && !!lp && lpHasPending(lp.data, market.data);
      }),
    );
  }, [isMe, resolvedKey, caller, wallet.connection]);

  useEffect(() => {
    void loadFees();
  }, [loadFees]);
  useEffect(() => {
    void loadLp();
  }, [loadLp]);

  const run = async (label: string, fn: () => Promise<{ text: string; sig: string }>) => {
    setBusy(label);
    setNotice(null);
    try {
      const r = await fn();
      setNotice({ ok: true, ...r });
      await Promise.all([loadFees(), loadLp(), wallet.refresh(), reload()]);
    } catch (e) {
      setNotice({ ok: false, text: friendlyError(e) });
    } finally {
      setBusy(null);
    }
  };

  const withdraw = () =>
    run("withdraw", async () => {
      const ixs = await buildWithdrawFeesIxs(getClients(), { caller: wallet.publicKey!, treasury: new PublicKey(treasury!) });
      const sig = await wallet.send(ixs);
      const mine = (toUsdc(fees ?? 0n) * (10_000 - feeSplitBps)) / 10_000;
      return { text: `Withdrew ${mUsdc(mine)} to your wallet.`, sig };
    });

  const collect = (market: string) =>
    run(`lp:${market}`, async () => {
      const info = await wallet.connection.getAccountInfo(new PublicKey(market));
      const ixs = await buildLpExitIxs(getClients(), {
        signer: wallet.publicKey!,
        market: new PublicKey(market),
        marketState: decodeMarket(info!.data),
      });
      const sig = await wallet.send(ixs);
      return { text: "Collected your liquidity from the settled market.", sig };
    });

  const settled = (rec?.callsWon ?? 0) + (rec?.callsLost ?? 0);
  const feeUsdc = toUsdc(fees ?? 0n);

  return (
    <div className="pt-4">
      <p className="text-sm text-ink-soft">{isMe ? "Your caller profile" : "Caller"}</p>
      <h1 className="font-display text-6xl font-black leading-none tracking-tight" title={caller}>
        {shortAddr(caller)}
      </h1>

      <div className="mt-8 grid grid-cols-3 gap-4">
        <Stat value={rec ? `${rec.callsWon}–${rec.callsLost}` : "0–0"} label="Hit and missed" testId="record" />
        <Stat value={rec?.winRate != null && settled > 0 ? `${Math.round(rec.winRate * 100)}%` : "–"} label="Hit rate" />
        <Stat value={String(rec?.callsTotal ?? 0)} label="Calls made" />
      </div>
      {rec && rec.callsAdminResolved > 0 && (
        <p className="mt-2 text-sm text-muted">{rec.callsAdminResolved} settled by admin after a missed price window.</p>
      )}

      <section className="mt-10 rounded-3xl bg-white p-5 sm:p-6" aria-label="Creator fees">
        <h2 className="font-display text-3xl font-extrabold">Creator fees</h2>
        <p className="mt-2 text-ink-soft">
          Every trade on this caller&apos;s markets pays 1% to them. {feeSplitBps / 100}% of that goes to the Crier treasury
          on withdrawal.
        </p>
        <p className="mt-4 text-lg">
          Waiting to be withdrawn: <strong data-testid="fees">{fees === null ? "…" : mUsdc(feeUsdc)}</strong>
          {rec && BigInt(rec.feesWithdrawn) > 0n && (
            <span className="text-ink-soft"> ({mUsdc(toUsdc(BigInt(rec.feesWithdrawn)))} withdrawn so far)</span>
          )}
        </p>
        {isMe && (
          <button
            type="button"
            data-testid="withdraw"
            disabled={!treasury || !fees || fees === 0n || !!busy}
            onClick={withdraw}
            className="mt-4 rounded-2xl bg-ink px-5 py-3 font-semibold text-paper disabled:opacity-40"
          >
            {busy === "withdraw" ? "Withdrawing…" : `Withdraw ${mUsdc((feeUsdc * (10_000 - feeSplitBps)) / 10_000)}`}
          </button>
        )}
        {isMe && lpMarkets.length > 0 && (
          <div className="mt-6 border-t border-rule pt-4">
            <h3 className="font-semibold">Liquidity to collect</h3>
            <ul className="mt-2 space-y-2">
              {lpMarkets.map((m) => {
                const c = calls.find((x) => x.market === m);
                return (
                  <li key={m} className="flex items-center justify-between gap-3">
                    <span className="text-ink-soft">{c?.headline ?? shortAddr(m)}</span>
                    <button
                      type="button"
                      data-testid="lp-collect"
                      disabled={!!busy}
                      onClick={() => collect(m)}
                      className="rounded-full bg-paper px-4 py-1.5 text-sm font-semibold hover:bg-paper-deep disabled:opacity-40"
                    >
                      {busy === `lp:${m}` ? "Collecting…" : "Collect"}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {notice && (
          <p role="status" data-testid="profile-notice" className={`mt-3 text-sm ${notice.ok ? "text-ok" : "text-fade-deep"}`}>
            {notice.text}{" "}
            {notice.sig && (
              <a className="underline" href={explorerTx(notice.sig)} target="_blank" rel="noreferrer">
                View transaction
              </a>
            )}
          </p>
        )}
      </section>

      <section className="mt-10">
        <h2 className="px-4 text-sm font-semibold text-muted">Calls</h2>
        {calls.length === 0 ? (
          <p className="mt-2 px-4 text-ink-soft">
            No calls yet.{" "}
            {isMe && (
              <Link href="/new" className="font-semibold text-back underline underline-offset-4">
                Make your first call
              </Link>
            )}
          </p>
        ) : (
          <ul className="mt-1 divide-y divide-rule/70">
            {calls.map((c) => (
              <CallRow key={c.address} call={c} caller={rec ?? undefined} now={now} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

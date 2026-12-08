"use client";
import { useCallback, useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import {
  COPY_MAX_OPEN,
  COPY_MIN_AMOUNT_RAW,
  COPY_SLIPPAGE_BPS,
  COPY_WINDOW_SECS,
  buildCopyCloseIx,
  buildCopyFundsIx,
  buildCopyOpenIxs,
  buildCopyUpdateIx,
  copyTraderUsdc,
  copyVaultPda,
  decodeCopyVault,
  tokenAmount,
  toUsdc,
  type CopyVaultAccount,
} from "@crier/core";
import { getClients } from "@/lib/clients";
import { friendlyError } from "@/lib/txError";
import { explorerTx } from "@/lib/env";
import { useActiveWallet } from "@/wallet/WalletContext";

const n2 = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });
const rawOf = (v: number) => BigInt(Math.round(v * 1e6));

/** D2: the visitor's copy vault for `caller`, with its idle mUSDC. */
function useVault(follower: PublicKey | null, caller: string) {
  const [state, setState] = useState<{ vault: CopyVaultAccount | null; idle: bigint } | undefined>(undefined);
  const load = useCallback(async () => {
    if (!follower) return setState(undefined);
    const address = copyVaultPda(follower, new PublicKey(caller));
    const [v, t] = await getClients()
      .connection.getMultipleAccountsInfo([address, copyTraderUsdc(address)], "confirmed")
      .catch(() => [null, null]);
    setState({ vault: v ? decodeCopyVault(address, v.data) : null, idle: tokenAmount(t?.data) ?? 0n });
  }, [follower, caller]);
  useEffect(() => {
    void load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [load]);
  return { state, reload: load };
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="font-mono text-[11px] tracking-[0.1em] text-muted uppercase">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

const input = "num w-full rounded-xl border border-ink/30 bg-paper px-3 py-2.5 text-[16px]";

export function CopyPanel({ caller, callerName }: { caller: string; callerName: string }) {
  const wallet = useActiveWallet();
  const me = wallet.publicKey;
  const { state, reload } = useVault(me, caller);
  const [side, setSide] = useState<"back" | "fade">("back");
  const [perCall, setPerCall] = useState("2");
  const [maxOpen, setMaxOpen] = useState(2);
  const [deposit, setDeposit] = useState("10");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);
  if (!me || me.toBase58() === caller) return null;

  const run = async (label: string, fn: () => Promise<{ text: string; sig: string }>) => {
    setBusy(label);
    setNotice(null);
    try {
      setNotice({ ok: true, ...(await fn()) });
      await Promise.all([reload(), wallet.refresh()]);
    } catch (e) {
      setNotice({ ok: false, text: friendlyError(e) });
    } finally {
      setBusy(null);
    }
  };

  const vault = state?.vault ?? null;
  const per = Number(perCall);
  const dep = Number(deposit);
  // The keeper skips copies under COPY_MIN_AMOUNT_RAW (1 mUSDC).
  const validOpen = per >= Number(COPY_MIN_AMOUNT_RAW) / 1e6 && per <= 50 && dep >= 0 && dep <= 1_000;

  const open = () =>
    run("open", async () => {
      const ixs = await buildCopyOpenIxs(getClients(), {
        follower: me,
        caller: new PublicKey(caller),
        amountPerCallRaw: rawOf(per),
        maxOpen,
        fade: side === "fade",
        depositRaw: rawOf(dep),
      });
      return { text: `Copying ${callerName}: ${side === "back" ? "Back" : "Fade"} ${n2(per)} mUSDC per new call.`, sig: await wallet.send(ixs) };
    });

  const update = (active: boolean) =>
    run(active ? "resume" : "pause", async () => {
      const ix = await buildCopyUpdateIx(getClients(), {
        follower: me,
        vault: vault!.address,
        amountPerCallRaw: vault!.amountPerCall,
        maxOpen: vault!.maxOpen,
        fade: vault!.fade,
        active,
      });
      return { text: active ? "Copying resumed." : "Copying paused. Open positions still settle.", sig: await wallet.send([ix]) };
    });

  const funds = (withdraw: boolean, amountRaw: bigint) =>
    run(withdraw ? "withdraw" : "add", async () => {
      const ix = await buildCopyFundsIx(getClients(), { follower: me, vault: vault!.address, amountRaw, withdraw });
      return { text: `${withdraw ? "Withdrew" : "Added"} ${n2(toUsdc(amountRaw))} mUSDC.`, sig: await wallet.send([ix]) };
    });

  const close = () =>
    run("close", async () => {
      const ix = await buildCopyCloseIx(getClients(), { follower: me, vault: vault!.address });
      return { text: "Vault closed. Everything is back in your wallet.", sig: await wallet.send([ix]) };
    });

  return (
    <section className="mt-6 rounded-[28px] border-2 border-ink p-6 sm:p-8" aria-label="Copy this caller" data-testid="copy-panel">
      <p className="font-mono text-[11px] tracking-[0.12em] text-muted uppercase">Copy-back vault · devnet mUSDC</p>
      {state === undefined ? (
        <p className="mt-3 text-muted">Loading…</p>
      ) : vault ? (
        <>
          <p className="display mt-2 text-[28px]" data-testid="copy-status">
            {vault.active ? "Copying" : "Paused"}: {vault.fade ? "Fade" : "Back"} {n2(toUsdc(vault.amountPerCall))} mUSDC per call
          </p>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-[14px]">
            {[
              ["Idle", `${n2(toUsdc(state.idle))} mUSDC`],
              ["Open", `${vault.open} / ${vault.maxOpen}`],
              ["Copied", String(vault.executed)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="font-mono text-[11px] text-muted uppercase">{k}</dt>
                <dd className="num text-[18px] font-semibold" data-testid={`copy-${k.toLowerCase()}`}>
                  {v}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} onClick={() => update(!vault.active)} className="press rounded-full bg-ink px-4 py-2 text-[14px] font-semibold text-paper disabled:opacity-40" data-testid="copy-toggle">
              {vault.active ? "Pause" : "Resume"}
            </button>
            <button type="button" disabled={!!busy} onClick={() => funds(false, rawOf(10))} className="press rounded-full border border-ink/30 px-4 py-2 text-[14px] disabled:opacity-40">
              Add 10 mUSDC
            </button>
            <button type="button" disabled={!!busy || state.idle === 0n} onClick={() => funds(true, state.idle)} className="press rounded-full border border-ink/30 px-4 py-2 text-[14px] disabled:opacity-40" data-testid="copy-withdraw">
              Withdraw idle
            </button>
            <button
              type="button"
              disabled={!!busy || vault.open > 0}
              title={vault.open > 0 ? "Wait until open copies settle" : undefined}
              onClick={close}
              className="press rounded-full border border-rust/40 px-4 py-2 text-[14px] text-rust disabled:opacity-40"
              data-testid="copy-close"
            >
              Close vault
            </button>
          </div>
          {state.idle < vault.amountPerCall && vault.active && <p className="mt-3 text-[13px] text-rust">Not enough idle mUSDC for the next copy. Add funds.</p>}
        </>
      ) : (
        <>
          <p className="display mt-2 text-[28px]">Copy {callerName}</p>
          <p className="mt-2 text-[15px] text-ink-soft">
            Each new call by this caller is bought for you within {COPY_WINDOW_SECS / 60} minutes, at most {COPY_SLIPPAGE_BPS / 100}% above its opening price, or skipped. Settles by
            itself; withdraw idle mUSDC anytime.
          </p>
          <div className="mt-4 flex gap-2" role="radiogroup" aria-label="Side">
            {(["back", "fade"] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={side === s}
                onClick={() => setSide(s)}
                className={`press rounded-full border px-4 py-2 text-[14px] capitalize ${side === s ? "border-ink bg-ink text-paper" : "border-ink/30"}`}
              >
                {s === "back" ? "Back (YES)" : "Fade (NO)"}
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <Field label="Per call">
              <input className={input} inputMode="decimal" value={perCall} onChange={(e) => setPerCall(e.target.value.replace(/[^\d.]/g, ""))} data-testid="copy-per-call" />
            </Field>
            <Field label="Max open">
              <select className={input} value={maxOpen} onChange={(e) => setMaxOpen(Number(e.target.value))}>
                {Array.from({ length: COPY_MAX_OPEN }, (_, i) => i + 1).map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </Field>
            <Field label="Deposit">
              <input className={input} inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value.replace(/[^\d.]/g, ""))} data-testid="copy-deposit" />
            </Field>
          </div>
          {perCall !== "" && per < 1 && <p className="mt-2 text-[13px] text-rust">At least 1 mUSDC per call.</p>}
          {per > 5 && <p className="mt-2 text-[13px] text-muted">Large copies move thin markets past the {COPY_SLIPPAGE_BPS / 100}% bound and get skipped.</p>}
          <button
            type="button"
            disabled={!validOpen || !!busy}
            onClick={open}
            className="press mt-5 w-full rounded-2xl bg-ink px-5 py-3.5 text-[16px] font-semibold text-paper hover:bg-accent hover:text-ink disabled:opacity-40"
            data-testid="copy-open"
          >
            {busy === "open" ? "Opening…" : `Copy with ${n2(dep)} mUSDC`}
          </button>
        </>
      )}
      {notice && (
        <p role="status" data-testid="copy-notice" className={`mt-4 rounded-xl px-3 py-2 text-[14px] ${notice.ok ? "bg-ink/5" : "bg-rust/10 text-rust"}`}>
          {notice.text}{" "}
          {notice.sig && (
            <a className="underline" href={explorerTx(notice.sig)} target="_blank" rel="noreferrer">
              View transaction
            </a>
          )}
        </p>
      )}
    </section>
  );
}

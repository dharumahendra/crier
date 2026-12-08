"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
import { ChipAmount } from "./kit";
import { Icon } from "./ui";
import { toast } from "./Toast";

const n2 = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });
const rawOf = (v: number) => BigInt(Math.round(v * 1e6));
const MAX_PER_CALL = 50;
const MAX_DEPOSIT = 1_000;
const MIN_PER_CALL = Number(COPY_MIN_AMOUNT_RAW) / 1e6;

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

/* ---------------- O2 wizard ---------------- */

interface Rules {
  deposit: number | null;
  perCall: number | null;
  maxOpen: number;
  fade: boolean;
}

function Bars({ step }: { step: number }) {
  return (
    <span className="flex items-center gap-1.5" aria-hidden>
      {[1, 2, 3].map((i) => (
        <span key={i} className={`h-1.5 rounded-full ${i <= step ? "bg-accent" : "bg-ink/15"} ${i === step ? "w-9" : "w-5"}`} />
      ))}
    </span>
  );
}

function CopyWizard({
  callerName,
  balance,
  busy,
  onStart,
  onClose,
}: {
  callerName: string;
  balance: number | null;
  busy: boolean;
  onStart: (r: Required<{ [K in keyof Rules]: NonNullable<Rules[K]> }>) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState(1);
  const [r, setR] = useState<Rules>({ deposit: 100, perCall: 10, maxOpen: 2, fade: false });
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = prev;
    };
  }, [onClose, busy]);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("h2")?.focus();
  }, [step]);

  const dep = r.deposit ?? 0;
  const per = r.perCall ?? 0;
  const depErr = dep > MAX_DEPOSIT ? `Max deposit ${MAX_DEPOSIT.toLocaleString("en-US")}` : balance !== null && dep > balance ? "More than your balance" : null;
  const perErr = per > MAX_PER_CALL ? `Max ${MAX_PER_CALL} per call` : per > 0 && per < MIN_PER_CALL ? `At least ${MIN_PER_CALL} mUSDC` : per > dep ? "More than the deposit" : null;
  const titles = ["Fund your copy vault", "Set the rules", "Review and start"];
  const primary = "press flex h-14 flex-1 items-center justify-center gap-2 rounded-full text-[17px] font-semibold disabled:opacity-40";
  const back = "press h-14 rounded-full border-2 border-ink px-6 text-[17px] font-semibold";
  const seg = (on: boolean) => `press h-12 flex-1 rounded-2xl border-2 border-ink text-[17px] font-semibold ${on ? "bg-ink text-paper" : "hover:bg-paper-deep"}`;

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6" role="presentation">
      <div className="scrim-in absolute inset-0 bg-ink/60" onClick={busy ? undefined : onClose} aria-hidden />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-wizard-title"
        data-testid="copy-wizard"
        className="sheet-in sm-popup relative max-h-[92vh] w-full overflow-y-auto rounded-t-[28px] bg-paper px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:max-w-[440px] sm:rounded-[28px] sm:px-7 sm:pt-7"
      >
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-ink/20 sm:hidden" aria-hidden />
        <div className="flex items-center gap-3">
          <Bars step={step} />
          <span className="font-mono text-[11px] tracking-[0.14em] text-muted uppercase">Step {step} / 3</span>
          <button type="button" aria-label="Close" disabled={busy} onClick={onClose} className="ml-auto grid h-10 w-10 place-items-center rounded-full hover:bg-paper-deep">
            <Icon name="plus" className="h-6 w-6 rotate-45" />
          </button>
        </div>
        <div key={step} className="step-in">
          <h2 id="copy-wizard-title" tabIndex={-1} className="display mt-4 text-[30px] outline-none">
            {titles[step - 1]}
          </h2>

          {step === 1 && (
            <>
              <p className="mt-2 text-[15px] text-ink-soft">Money sits in a vault only you can withdraw from. Copies spend from here, never from your wallet.</p>
              <div className="mt-5 rounded-2xl border-2 border-ink px-4 py-3">
                <p className="font-mono text-[11px] tracking-[0.14em] text-muted uppercase">Deposit</p>
                <p className="mt-1 flex items-baseline gap-2">
                  <span className="display text-[52px] leading-none">{r.deposit ? n2(r.deposit) : "0"}</span>
                  <span className="font-mono text-[13px] text-muted">mUSDC</span>
                </p>
              </div>
              <ChipAmount className="mt-3" options={[50, 100, 250]} value={r.deposit} onChange={(v) => setR({ ...r, deposit: v })} customLabel="Deposit (mUSDC)" />
              <p className="mt-3 flex justify-between font-mono text-[11px] tracking-[0.12em] text-muted uppercase">
                <span>Balance {balance === null ? "…" : n2(balance)}</span>
                <span>Max deposit {MAX_DEPOSIT.toLocaleString("en-US")}</span>
              </p>
              {depErr && <p className="mt-2 font-mono text-[12px] text-rust">{depErr}</p>}
              <div className="mt-6 flex">
                <button type="button" disabled={!(dep > 0) || !!depErr} onClick={() => setStep(2)} className={`${primary} bg-ink text-paper`}>
                  Set the rules <Icon name="chevronRight" className="h-4 w-4" />
                </button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <p className="mt-2 text-[15px] text-ink-soft">We copy only new calls, within {COPY_WINDOW_SECS / 60} minutes of publishing.</p>
              <p className="mt-5 flex justify-between text-[16px] font-semibold">
                Per call <span className="font-mono text-[11px] font-normal text-muted">≤ {MAX_PER_CALL}</span>
              </p>
              <ChipAmount className="mt-2" options={[5, 10, 25, 50]} value={r.perCall} onChange={(v) => setR({ ...r, perCall: v })} customLabel="Per call (mUSDC)" />
              {perErr && <p className="mt-2 font-mono text-[12px] text-rust">{perErr}</p>}
              <p className="mt-5 flex justify-between text-[16px] font-semibold">
                Max open positions <span className="font-mono text-[11px] font-normal text-muted">1–{COPY_MAX_OPEN}</span>
              </p>
              <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Max open positions">
                {Array.from({ length: COPY_MAX_OPEN }, (_, i) => i + 1).map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={r.maxOpen === n} onClick={() => setR({ ...r, maxOpen: n })} className={seg(r.maxOpen === n)}>
                    {n}
                  </button>
                ))}
              </div>
              <p className="mt-5 flex justify-between text-[16px] font-semibold">
                Max slippage <span className="font-mono text-[11px] font-normal text-muted">≤ {COPY_SLIPPAGE_BPS / 100}%</span>
              </p>
              <p className="mt-1 text-[14px] text-ink-soft">
                Fixed by the program: a copy more than {COPY_SLIPPAGE_BPS / 100}% above the opening price is skipped.
              </p>
              <label className="mt-5 flex cursor-pointer items-center gap-3 rounded-2xl bg-paper-deep px-4 py-3 text-[15px]">
                <span className="flex-1">Fade instead: buy NO on each new call</span>
                <input type="checkbox" role="switch" className="peer sr-only" checked={r.fade} onChange={(e) => setR({ ...r, fade: e.target.checked })} />
                <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-ink/20 transition-colors peer-checked:bg-accent peer-focus-visible:outline-3 peer-focus-visible:outline-accent after:absolute after:top-1 after:left-1 after:h-5 after:w-5 after:rounded-full after:bg-ink after:transition-transform peer-checked:after:translate-x-5" />
              </label>
              <div className="mt-6 flex gap-3">
                <button type="button" onClick={() => setStep(1)} className={back}>
                  Back
                </button>
                <button type="button" disabled={!(per > 0) || !!perErr} onClick={() => setStep(3)} className={`${primary} bg-ink text-paper`}>
                  Review <Icon name="chevronRight" className="h-4 w-4" />
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <p className="mt-2 text-[15px] text-ink-soft">Copying is automation run by Crier’s keeper (off-chain). Your funds stay in your vault PDA on-chain.</p>
              <dl className="mt-5 divide-y divide-rule border-t-2 border-ink">
                {(
                  [
                    ["Caller", callerName],
                    ["Side", r.fade ? "Fade (NO)" : "Back (YES)"],
                    ["Deposit", `${n2(dep)} mUSDC`],
                    ["Per call", `${n2(per)} mUSDC`],
                    ["Max open", `${r.maxOpen} ${r.maxOpen === 1 ? "position" : "positions"}`],
                    ["Slippage", `≤ ${(COPY_SLIPPAGE_BPS / 100).toFixed(1)}%`],
                    ["Window", `first ${COPY_WINDOW_SECS / 60} min`],
                  ] as [string, string][]
                ).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2.5 text-[15px]">
                    <dt className="text-ink-soft">{k}</dt>
                    <dd className="font-mono font-bold">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 flex gap-2 rounded-2xl border border-ink/15 px-4 py-3 text-[14px] text-ink-soft">
                <Icon name="warning" className="h-5 w-5 shrink-0" />
                Pause or withdraw idle funds anytime. Open positions settle normally. Devnet only — not real money.
              </p>
              <div className="mt-6 flex gap-3">
                <button type="button" disabled={busy} onClick={() => setStep(2)} className={back}>
                  Back
                </button>
                <button
                  type="button"
                  data-testid="copy-open"
                  disabled={busy}
                  onClick={() => onStart({ deposit: dep, perCall: per, maxOpen: r.maxOpen, fade: r.fade })}
                  className={`${primary} bg-accent text-ink hover:bg-accent-deep`}
                >
                  {busy ? (
                    <>
                      <Icon name="spinner" className="h-5 w-5" /> Opening…
                    </>
                  ) : (
                    <>
                      Start copying <Icon name="chevronRight" className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ---------------- Page 04 v2 copy vault card ---------------- */

export function CopyPanel({ caller, callerName }: { caller: string; callerName: string }) {
  const wallet = useActiveWallet();
  const me = wallet.publicKey;
  const { state, reload } = useVault(me, caller);
  const [wizard, setWizard] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);
  // /c/<call> "Copy this caller" links here with #copy.
  useEffect(() => {
    if (window.location.hash === "#copy") document.getElementById("copy")?.scrollIntoView({ block: "center" });
  }, []);
  if (me && me.toBase58() === caller) return null;

  const run = async (label: string, fn: () => Promise<{ text: string; sig: string }>) => {
    setBusy(label);
    setNotice(null);
    try {
      const r = await fn();
      setNotice({ ok: true, ...r });
      await Promise.all([reload(), wallet.refresh()]);
      return true;
    } catch (e) {
      const text = friendlyError(e);
      setNotice({ ok: false, text });
      toast.rich({ tone: "error", title: "Transaction failed", body: text });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const vault = state?.vault ?? null;

  const start = async (r: { deposit: number; perCall: number; maxOpen: number; fade: boolean }) => {
    const ok = await run("open", async () => {
      const ixs = await buildCopyOpenIxs(getClients(), {
        follower: me!,
        caller: new PublicKey(caller),
        amountPerCallRaw: rawOf(r.perCall),
        maxOpen: r.maxOpen,
        fade: r.fade,
        depositRaw: rawOf(r.deposit),
      });
      return { text: `Copying ${callerName}: ${r.fade ? "Fade" : "Back"} ${n2(r.perCall)} mUSDC per new call.`, sig: await wallet.send(ixs) };
    });
    if (ok) {
      setWizard(false);
      toast.rich({ tone: "ok", icon: "copy", title: `Copying ${callerName}`, body: `Next call auto-${r.fade ? "fades" : "backs"} ${n2(r.perCall)} mUSDC.`, action: { label: "Manage copy", href: "/me" } });
    }
  };

  const update = (active: boolean) =>
    run(active ? "resume" : "pause", async () => {
      const ix = await buildCopyUpdateIx(getClients(), {
        follower: me!,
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
      const ix = await buildCopyFundsIx(getClients(), { follower: me!, vault: vault!.address, amountRaw, withdraw });
      return { text: `${withdraw ? "Withdrew" : "Added"} ${n2(toUsdc(amountRaw))} mUSDC.`, sig: await wallet.send([ix]) };
    });

  const close = () =>
    run("close", async () => {
      const ix = await buildCopyCloseIx(getClients(), { follower: me!, vault: vault!.address });
      return { text: "Vault closed. Everything is back in your wallet.", sig: await wallet.send([ix]) };
    });

  const ghost = "press min-h-11 rounded-full border border-white/25 px-4 text-[14px] font-medium hover:bg-white/10 disabled:opacity-40";
  return (
    <section id="copy" className="scroll-mt-32 rounded-[24px] bg-char p-6 text-paper sm:p-7" aria-label="Copy vault" data-testid="copy-panel">
      <p className="font-mono text-[11px] font-bold tracking-[0.16em] text-accent uppercase">Copy vault</p>
      {vault ? (
        <>
          <p className="display mt-3 text-[26px]" data-testid="copy-status">
            {vault.active ? "Copying" : "Paused"}: {vault.fade ? "Fade" : "Back"} {n2(toUsdc(vault.amountPerCall))} mUSDC per call
          </p>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-[14px]">
            {[
              ["Idle", `${n2(toUsdc(state!.idle))} mUSDC`],
              ["Open", `${vault.open} / ${vault.maxOpen}`],
              ["Copied", String(vault.executed)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="font-mono text-[11px] text-paper/55 uppercase">{k}</dt>
                <dd className="num text-[18px] font-semibold" data-testid={`copy-${k.toLowerCase()}`}>
                  {v}
                </dd>
              </div>
            ))}
          </dl>
          {state!.idle < vault.amountPerCall && vault.active && <p className="mt-3 text-[14px] text-fade">Low funds: not enough idle mUSDC for the next copy.</p>}
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} onClick={() => update(!vault.active)} className="press min-h-11 rounded-full bg-accent px-5 text-[14px] font-semibold text-ink disabled:opacity-40" data-testid="copy-toggle">
              {vault.active ? "Pause" : "Resume"}
            </button>
            <button type="button" disabled={!!busy} onClick={() => funds(false, rawOf(10))} className={ghost}>
              Add 10 mUSDC
            </button>
            <button type="button" disabled={!!busy || state!.idle === 0n} onClick={() => funds(true, state!.idle)} className={ghost} data-testid="copy-withdraw">
              Withdraw idle
            </button>
            <button
              type="button"
              disabled={!!busy || vault.open > 0}
              title={vault.open > 0 ? "Wait until open copies settle" : undefined}
              onClick={close}
              className={`${ghost} text-fade`}
              data-testid="copy-close"
            >
              Close vault
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="display mt-3 text-[28px]">Auto-back every new call.</p>
          <p className="mt-2 text-[15px] text-paper/70">
            Set a budget once. We place your copy of {callerName} within {COPY_WINDOW_SECS / 60} minutes of each new call.
          </p>
          <button
            type="button"
            data-testid="copy-start"
            disabled={!me || state === undefined}
            onClick={() => setWizard(true)}
            className="press mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-accent text-[17px] font-semibold text-ink hover:bg-accent-deep disabled:opacity-40"
          >
            <Icon name="copy" className="h-5 w-5" /> Copy this caller
          </button>
          <p className="mt-4 font-mono text-[10px] tracking-[0.14em] text-paper/45 uppercase">Off-chain automation · vault is on-chain</p>
        </>
      )}
      {notice && (
        <p role="status" data-testid="copy-notice" className={`mt-4 rounded-xl px-3 py-2 text-[14px] ${notice.ok ? "bg-white/10" : "bg-rust-soft text-rust"}`}>
          {notice.text}{" "}
          {notice.sig && (
            <a className="underline" href={explorerTx(notice.sig)} target="_blank" rel="noreferrer">
              View transaction
            </a>
          )}
        </p>
      )}
      {wizard && <CopyWizard callerName={callerName} balance={wallet.balances?.usdc ?? null} busy={busy === "open"} onStart={start} onClose={() => setWizard(false)} />}
    </section>
  );
}

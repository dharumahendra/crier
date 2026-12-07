"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { useActiveWallet } from "./WalletContext";
import { WalletOptions } from "./WalletOptions";
import { walletIcon } from "./icons";
import { Bolt, Close } from "@/components/ui";
import { NetworkSwitch } from "@/components/NetworkSwitch";
import { usePortfolio } from "@/components/usePortfolio";

export const shortAddr = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const fmt = (n: number, d = 2) => n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });

/** The wallet pill in the nav; opens the connect sheet (also opened from the trade panel). */
export function WalletChip({ landing = false, dark = false }: { tone?: string; landing?: boolean; dark?: boolean }) {
  const w = useActiveWallet();
  const adapter = useWallet();
  const [open, setOpen] = useState(false);
  const claimable = usePortfolio(60_000).totals?.claimable ?? 0;

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("crier:open-wallet", show);
    return () => window.removeEventListener("crier:open-wallet", show);
  }, []);

  const label =
    w.signer.kind === "pending" ? (
      <>
        {adapter.wallet && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={walletIcon(adapter.wallet.adapter.name, adapter.wallet.adapter.icon)} alt="" className="h-5 w-5 rounded-[5px]" />
        )}
        <span className="font-medium" data-testid="wallet-pending">
          {w.signer.connecting ? "Connecting…" : "Not connected"}
        </span>
      </>
    ) : w.status === "funding" ? (
      "Getting test funds…"
    ) : w.status === "loading" || !w.publicKey ? (
      "Connect wallet"
    ) : null;
  const tone = dark
    ? "border-paper/35 text-paper hover:bg-paper/10"
    : landing
      ? "border-ink/25 text-ink hover:bg-ink/5 md:border-paper/35 md:text-paper md:hover:bg-paper/10"
      : "border-ink/25 text-ink hover:bg-ink/5";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="wallet-chip"
        className={`press flex h-10 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-[14px] md:h-11 md:px-5 md:text-[15px] ${tone}`}
      >
        {label ?? (
          <>
            {w.kind === "burner" ? (
              <Bolt className="h-4 w-4 text-accent" />
            ) : adapter.wallet ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={walletIcon(adapter.wallet.adapter.name, adapter.wallet.adapter.icon)} alt="" className="h-5 w-5 rounded-[5px]" />
            ) : null}
            <span className="num font-medium" data-testid="wallet-usdc">
              {w.balances ? `${fmt(w.balances.usdc, 0)} mUSDC` : "–"}
            </span>
            {claimable > 0 && <span className="h-2 w-2 rounded-full bg-ok" aria-label={`${claimable} to claim`} data-testid="claimable-dot" />}
          </>
        )}
      </button>
      {open && <WalletSheet onClose={() => setOpen(false)} claimable={claimable} />}
    </>
  );
}

function WalletSheet({ onClose, claimable }: { onClose: () => void; claimable: number }) {
  const w = useActiveWallet();
  const adapter = useWallet();
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const address = w.publicKey?.toBase58();
  const funding = w.status === "funding";
  const small = "press rounded-full px-3.5 py-1.5 text-[13px] font-medium disabled:opacity-50";

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="presentation">
      <div className="scrim-in absolute inset-0 bg-ink/60 backdrop-blur-[6px]" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wallet-title"
        data-testid="wallet-menu"
        className="rise-in relative z-[61] max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-paper p-5 text-ink shadow-2xl sm:max-w-[470px] sm:rounded-[28px] sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="wallet-title" className="display text-[28px] leading-none sm:text-[32px]">
            Connect to Back or Fade
          </h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="press -mt-1 -mr-1 grid h-10 w-10 place-items-center rounded-full hover:bg-ink/5">
            <Close className="h-6 w-6" />
          </button>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="font-mono text-[12px] tracking-[0.1em] text-ink-soft uppercase">Network</span>
          <NetworkSwitch />
        </div>

        {w.signer.kind === "pending" ? (
          <section className="mt-5 rounded-[20px] bg-ink p-5 text-paper" aria-label="Connecting wallet" data-testid="wallet-connecting">
            <p className="flex items-center gap-2.5 text-[19px] font-semibold">
              {adapter.wallet && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={walletIcon(adapter.wallet.adapter.name, adapter.wallet.adapter.icon)} alt="" className="h-7 w-7 rounded-lg" />
              )}
              {w.signer.name}
              <span className="ml-auto rounded-full border border-white/30 px-3 py-1 font-mono text-[11px] font-bold">
                {w.signer.connecting ? "CONNECTING" : "NOT CONNECTED"}
              </span>
            </p>
            <p className="mt-2 text-[15px] leading-snug text-paper/80">
              {w.signer.connecting
                ? `Approve the connection in the ${w.signer.name} popup. Nothing is signed until it connects.`
                : `${w.signer.name} did not connect. Unlock it (and add a Solana account if it asks), then connect again.`}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {!w.signer.connecting && (
                <button type="button" onClick={w.retryConnect} className={`${small} bg-paper text-ink hover:bg-paper-deep`}>
                  Connect {w.signer.name}
                </button>
              )}
              <button type="button" onClick={w.switchToInstant} className={`${small} border border-white/25 text-paper hover:bg-white/10`}>
                Use the instant wallet
              </button>
            </div>
          </section>
        ) : w.kind === "burner" ? (
          <section className="mt-5 rounded-[20px] bg-ink p-5 text-paper" aria-label="Instant wallet">
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-2.5 text-[19px] font-semibold">
                <Bolt className="h-5 w-5 text-accent" />
                Instant wallet
              </p>
              <span className="rounded-full bg-accent px-3 py-1 font-mono text-[11px] font-bold tracking-wide text-ink">FASTEST</span>
            </div>
            <p className="mt-2 text-[15px] leading-snug text-paper/80">
              In-browser burner, auto-funded with 1,000 test mUSDC. No install. Export the key anytime.
            </p>
            {address && (
              <p className="mt-4 border-t border-white/15 pt-3 font-mono text-[12px] text-paper/70">
                Active ·{" "}
                <span className="text-paper" data-testid="wallet-address">
                  {shortAddr(address)}
                </span>
                {w.balances && (
                  <>
                    {" "}
                    · {fmt(w.balances.usdc)} mUSDC · {fmt(w.balances.sol, 3)} SOL
                  </>
                )}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={funding} onClick={() => void w.topUp()} className={`${small} bg-paper text-ink hover:bg-paper-deep`}>
                {funding ? "Sending test funds…" : "Get more test funds"}
              </button>
              <button
                type="button"
                className={`${small} border border-white/25 text-paper hover:bg-white/10`}
                onClick={async () => {
                  const k = w.burner.exportKey();
                  if (k) await navigator.clipboard.writeText(k);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? "Secret key copied" : "Copy secret key"}
              </button>
            </div>
          </section>
        ) : (
          <section className="mt-5 rounded-[20px] bg-ink p-5 text-paper" aria-label="Connected wallet">
            <p className="flex items-center gap-2.5 text-[19px] font-semibold">
              {adapter.wallet && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={walletIcon(adapter.wallet.adapter.name, adapter.wallet.adapter.icon)} alt="" className="h-7 w-7 rounded-lg" />
              )}
              {adapter.wallet?.adapter.name ?? "Your wallet"}
              <span className="ml-auto rounded-full bg-accent px-3 py-1 font-mono text-[11px] font-bold text-ink">CONNECTED</span>
            </p>
            {address && (
              <p className="mt-3 font-mono text-[12px] text-paper/70">
                <span className="text-paper" data-testid="wallet-address">
                  {shortAddr(address)}
                </span>
                {w.balances && (
                  <>
                    {" "}
                    · {fmt(w.balances.usdc)} mUSDC · {fmt(w.balances.sol, 3)} SOL
                  </>
                )}
              </p>
            )}
            <p className="mt-2 text-[13px] leading-snug text-paper/70">
              Trades go to Solana devnet. If your wallet says it cannot simulate, it is looking at another network: switch it to
              devnet.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="get-test-funds"
                disabled={funding}
                onClick={() => void w.topUp()}
                className={`${small} bg-paper text-ink hover:bg-paper-deep`}
              >
                {funding ? "Sending test funds…" : "Get devnet test funds"}
              </button>
              <button type="button" onClick={w.switchToInstant} className={`${small} border border-white/25 text-paper hover:bg-white/10`}>
                Switch to the instant wallet
              </button>
            </div>
          </section>
        )}

        {w.error && <p className="mt-3 text-sm text-rust">{w.error}</p>}

        {address && (
          <Link
            href="/me"
            onClick={onClose}
            data-testid="portfolio-link"
            className="press mt-5 flex items-center justify-between rounded-2xl bg-ink px-4 py-3.5 text-[16px] font-semibold text-paper hover:bg-char"
          >
            Portfolio
            <span className="flex items-center gap-2">
              {claimable > 0 && <span className="num rounded-full bg-ok px-2.5 py-0.5 text-[13px]">{claimable} to claim</span>}
              <span aria-hidden>→</span>
            </span>
          </Link>
        )}
        {address && (
          <Link
            href={`/u/${address}`}
            onClick={onClose}
            className="press mt-3 flex items-center justify-between rounded-2xl border border-ink/15 px-4 py-3 text-[15px] font-medium hover:bg-ink/5"
          >
            Your calls and fees
            <span aria-hidden>→</span>
          </Link>
        )}

        <p className="kicker mt-6 tracking-[0.12em] uppercase">Or use your wallet</p>
        <WalletOptions onDone={onClose} />

        <p className="mt-5 text-center text-[14px] text-ink-soft">Devnet only. Crier&apos;s relayer pays network fees for creating calls.</p>
      </div>
    </div>,
    document.body,
  );
}

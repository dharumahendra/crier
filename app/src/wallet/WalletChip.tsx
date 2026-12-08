"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { useActiveWallet } from "./WalletContext";
import { WalletOptions } from "./WalletOptions";
import { walletIcon } from "./icons";
import { Bolt, Check, Close, Icon, Star } from "@/components/ui";
import { NetworkSwitch } from "@/components/NetworkSwitch";
import { usePortfolio } from "@/components/usePortfolio";
import { Identicon } from "@/components/Identicon";
import { explorerAddress } from "@/lib/env";

export const shortAddr = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const fmt = (n: number, d = 2) => n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });

/**
 * The wallet chip in the nav (design C3-B): Connect wallet → Setting up → balance,
 * with an ok dot on the avatar when something can be claimed. A ready wallet
 * opens the dark wallet menu; otherwise the connect sheet (also opened from the
 * trade panel through `crier:open-wallet`).
 */
export function WalletChip({ dark = false, compact = false }: { dark?: boolean; compact?: boolean | "below-lg" }) {
  // "below-lg": one chip that is compact under the lg breakpoint, so the navbar never mounts two
  // (two chips would both open their sheet on `crier:open-wallet`).
  const pick = (yes: string, below: string, no: string) => (compact === true ? yes : compact ? below : no);
  const sr = pick("sr-only", "max-lg:sr-only", "");
  const w = useActiveWallet();
  const adapter = useWallet();
  const [sheet, setSheet] = useState(false);
  const [menu, setMenu] = useState(false);
  const claimable = usePortfolio(30_000).totals?.claimable ?? 0;
  const box = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const show = () => {
      setMenu(false);
      setSheet(true);
    };
    window.addEventListener("crier:open-wallet", show);
    return () => window.removeEventListener("crier:open-wallet", show);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setMenu(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(false);
      chip.current?.focus();
    };
    window.addEventListener("pointerdown", out);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", out);
      window.removeEventListener("keydown", esc);
    };
  }, [menu]);

  const address = w.publicKey?.toBase58() ?? null;
  const pending = w.signer.kind === "pending";
  const settingUp = !pending && !!address && (w.status === "loading" || w.status === "funding") && !w.balances;
  const ready = !pending && !!address && !!w.balances;
  const border = dark ? "border-paper/35 text-paper hover:bg-paper/10" : "border-ink/20 text-ink hover:bg-ink/5";

  let body: React.ReactNode;
  let cls = `press flex h-11 items-center gap-2 whitespace-nowrap rounded-full border text-[15px] ${border}`;
  if (pending) {
    body = (
      <>
        {adapter.wallet && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={walletIcon(adapter.wallet.adapter.name, adapter.wallet.adapter.icon)} alt="" className="h-5 w-5 rounded-[5px]" />
        )}
        <span className={`font-medium ${sr}`} data-testid="wallet-pending">
          {w.signer.kind === "pending" && w.signer.connecting ? "Connecting…" : "Not connected"}
        </span>
      </>
    );
    cls += pick(" w-11 justify-center", " max-lg:w-11 max-lg:justify-center lg:px-4", " px-4");
  } else if (settingUp) {
    body = (
      <>
        <Icon name="spinner" className="h-4 w-4" strokeWidth={2} />
        <span className={sr}>{w.status === "funding" ? "Getting test funds…" : "Setting up wallet…"}</span>
      </>
    );
    cls = `flex h-11 items-center gap-2 whitespace-nowrap rounded-full text-[15px] ${dark ? "bg-white/10 text-paper/70" : "bg-paper-deep text-ink-soft"} ${pick("w-11 justify-center", "max-lg:w-11 max-lg:justify-center lg:px-4", "px-4")}`;
  } else if (ready && address) {
    body = (
      <>
        <span className="relative">
          <Identicon address={address} className={pick("h-9 w-9", "h-9 w-9 lg:h-8 lg:w-8", "h-8 w-8")} />
          {claimable > 0 && (
            <Star
              spikes={10}
              className="pop-in absolute -top-1 -right-1 h-3 w-3 text-ok"
              role="img"
              aria-hidden={false}
              aria-label={`${claimable} to claim`}
              data-testid="claimable-dot"
            />
          )}
        </span>
        <span className={`num font-medium ${sr}`} data-testid="wallet-usdc">
          {fmt(w.balances!.usdc, 0)} mUSDC
        </span>
        {compact !== true && <Icon name="chevronDown" className={`chev h-4 w-4 opacity-70 ${pick("", "max-lg:hidden", "")}`} strokeWidth={2} />}
      </>
    );
    cls += pick(
      " h-12 w-12 justify-center border-2 p-0",
      " max-lg:h-12 max-lg:w-12 max-lg:justify-center max-lg:border-2 max-lg:p-0 lg:py-1 lg:pr-4 lg:pl-1.5",
      " py-1 pr-4 pl-1.5",
    );
  } else {
    body = (
      <>
        <Icon name="wallet" className="h-5 w-5" />
        <span className={sr}>Connect wallet</span>
      </>
    );
    cls += pick(" w-11 justify-center", " max-lg:w-11 max-lg:justify-center lg:border-current lg:px-4 lg:font-medium", " border-current px-4 font-medium");
  }

  return (
    <div ref={box} className="relative">
      <button
        ref={chip}
        type="button"
        onClick={() => (ready ? setMenu((m) => !m) : setSheet(true))}
        aria-haspopup={ready ? "menu" : "dialog"}
        aria-expanded={ready ? menu : sheet}
        data-testid="wallet-chip"
        className={cls}
      >
        {body}
      </button>
      {menu && address && (
        <WalletMenu
          address={address}
          claimable={claimable}
          onClose={() => setMenu(false)}
          onSwitch={() => {
            setMenu(false);
            if (w.kind === "connected") w.switchToInstant();
            else setSheet(true);
          }}
        />
      )}
      {sheet && <WalletSheet onClose={() => setSheet(false)} claimable={claimable} />}
    </div>
  );
}

/** C3-C: the dark wallet menu (z:60), anchored to the chip. */
function WalletMenu({ address, claimable, onClose, onSwitch }: { address: string; claimable: number; onClose: () => void; onSwitch: () => void }) {
  const w = useActiveWallet();
  const [copied, setCopied] = useState(false);
  const funding = w.status === "funding";
  const item = "flex min-h-11 w-full items-center gap-3 px-5 py-2.5 text-left text-[16px] hover:bg-white/8";
  return (
    <div
      role="menu"
      aria-label="Wallet"
      data-testid="wallet-dropdown"
      className="menu-in absolute top-full right-0 z-[60] mt-3 w-[340px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl bg-ink text-paper shadow-[8px_8px_0_0_var(--color-accent)]"
    >
      <div className="px-5 pt-5">
        <div className="flex items-center gap-3">
          <Identicon address={address} tone="accent" className="h-9 w-9" />
          <span className="num text-[15px]" data-testid="wallet-address">
            {shortAddr(address)}
          </span>
          <span className="ml-auto flex items-center gap-1">
            <button
              type="button"
              aria-label={copied ? "Address copied" : "Copy address"}
              onClick={async () => {
                await navigator.clipboard.writeText(address).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"
            >
              {copied ? <Check className="h-4 w-4 text-ok" /> : <Icon name="copy" className="h-4 w-4" />}
            </button>
            <a
              href={explorerAddress(address)}
              target="_blank"
              rel="noreferrer"
              aria-label="View wallet on Solana Explorer (devnet)"
              className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"
            >
              <Icon name="external" className="h-4 w-4" />
            </a>
          </span>
        </div>
        <p className="mt-4 font-mono text-[11px] tracking-[0.14em] text-paper/55 uppercase">Balance</p>
        <p className="display mt-1 text-[34px]" suppressHydrationWarning>
          {w.balances ? fmt(w.balances.usdc) : "–"} mUSDC
        </p>
        <button
          type="button"
          data-testid="get-test-funds"
          disabled={funding}
          onClick={() => void w.topUp()}
          className="press mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-accent text-[16px] font-semibold text-ink hover:bg-accent-deep disabled:opacity-60"
        >
          <Icon name="drop" className="h-4 w-4" /> {funding ? "Sending test funds…" : "Get test funds"}
        </button>
      </div>
      <div className="mt-5 border-t border-white/12 py-2">
        <Link href="/me" onClick={onClose} role="menuitem" className={item} data-testid="portfolio-link">
          <Icon name="briefcase" className="h-5 w-5" />
          Portfolio{claimable > 0 ? ` · ${claimable} to claim` : ""}
          {claimable > 0 && <span className="pop-in ml-auto h-2 w-2 rounded-full bg-ok" aria-hidden />}
        </Link>
        <Link href={`/u/${address}`} onClick={onClose} role="menuitem" className={item}>
          <Icon name="user" className="h-5 w-5" /> My caller profile
        </Link>
        <Link href="/me#telegram" onClick={onClose} role="menuitem" className={item}>
          <Icon name="send" className="h-5 w-5" /> Telegram alerts
        </Link>
        <button type="button" role="menuitem" onClick={onSwitch} className={`${item} text-accent`}>
          <Icon name="logout" className="h-5 w-5" /> {w.kind === "connected" ? "Disconnect" : "Switch wallet"}
        </button>
      </div>
    </div>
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

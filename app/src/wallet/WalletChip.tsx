"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useActiveWallet } from "./WalletContext";

export const shortAddr = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const fmt = (n: number, d = 2) => n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });

export function WalletChip() {
  const w = useActiveWallet();
  const adapter = useWallet();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const installed = adapter.wallets.filter(
    (x) => x.readyState === WalletReadyState.Installed || x.readyState === WalletReadyState.Loadable,
  );
  const label =
    w.status === "funding" ? "Getting test funds…" : w.status === "loading" || !w.publicKey ? "Loading wallet…" : null;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        data-testid="wallet-chip"
        className="flex items-center gap-2 whitespace-nowrap rounded-full border border-rule bg-white/70 px-3 py-1.5 text-sm hover:bg-white"
      >
        {label ?? (
          <>
            <span className={`hidden sm:inline ${w.kind === "burner" ? "text-muted" : "text-ink"}`}>
              {w.kind === "burner" ? "Test wallet" : adapter.wallet?.adapter.name}
            </span>
            <span className="font-semibold" data-testid="wallet-usdc">
              {w.balances ? `${fmt(w.balances.usdc, 0)} mUSDC` : "–"}
            </span>
          </>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-72 rounded-xl border border-rule bg-white p-4 text-sm shadow-[0_12px_32px_-12px_rgb(27_23_64/0.35)]">
          {w.publicKey && (
            <p className="text-muted">
              {w.kind === "burner" ? "Test wallet in this browser" : "Connected wallet"}{" "}
              <span className="font-medium text-ink" data-testid="wallet-address">
                {shortAddr(w.publicKey.toBase58())}
              </span>
            </p>
          )}
          {w.balances && (
            <p className="mt-1">
              {fmt(w.balances.usdc)} mUSDC and {fmt(w.balances.sol, 3)} SOL
            </p>
          )}
          {w.error && <p className="mt-2 text-fade-deep">{w.error}</p>}
          {w.publicKey && (
            <Link
              href={`/u/${w.publicKey.toBase58()}`}
              onClick={() => setOpen(false)}
              className="mt-3 block rounded-lg bg-paper px-3 py-2 font-medium hover:bg-paper-deep"
            >
              Your calls and fees
            </Link>
          )}

          {w.kind === "burner" ? (
            <>
              <button
                type="button"
                className="mt-3 w-full rounded-lg bg-paper px-3 py-2 text-left hover:bg-paper-deep"
                onClick={() => void w.topUp()}
              >
                Get more test funds
              </button>
              <button
                type="button"
                className="mt-2 w-full rounded-lg bg-paper px-3 py-2 text-left hover:bg-paper-deep"
                onClick={async () => {
                  const k = w.burner.exportKey();
                  if (k) await navigator.clipboard.writeText(k);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? "Secret key copied" : "Copy secret key (import into Phantom or Solflare)"}
              </button>
              <p className="mt-4 font-medium">Use your own wallet</p>
              {installed.length === 0 ? (
                <p className="mt-1 text-muted">
                  No wallet extension found. Open this page in the Solflare or Phantom app, or keep using the test wallet.
                </p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {installed.map((x) => (
                    <li key={x.adapter.name}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 hover:bg-paper"
                        onClick={async () => {
                          adapter.select(x.adapter.name);
                          setOpen(false);
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={x.adapter.icon} alt="" className="h-5 w-5" />
                        Connect {x.adapter.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-muted">Switch the wallet to devnet before trading.</p>
            </>
          ) : (
            <>
              <button
                type="button"
                data-testid="get-test-funds"
                disabled={w.status === "funding"}
                className="mt-3 w-full rounded-lg bg-paper px-3 py-2 text-left hover:bg-paper-deep disabled:opacity-50"
                onClick={() => void w.topUp()}
              >
                {w.status === "funding" ? "Sending test funds…" : "Get devnet test funds (mUSDC and a little SOL)"}
              </button>
              <p className="mt-2 text-xs text-muted">
                Trades are sent to Solana devnet. If your wallet warns that it cannot simulate, it is checking another
                network; switch it to devnet.
              </p>
              <button
                type="button"
                className="mt-3 w-full rounded-lg bg-paper px-3 py-2 text-left hover:bg-paper-deep"
                onClick={() => void adapter.disconnect()}
              >
                Disconnect and use the test wallet
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

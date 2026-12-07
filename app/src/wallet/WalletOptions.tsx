"use client";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useActiveWallet } from "./WalletContext";
import { SITE_URL } from "@/lib/env";
import { isMobileUA, walletOptions, type WalletOption } from "./options";
import { walletIcon } from "./icons";

const NOTE: Record<WalletOption["action"], string> = {
  connect: "Detected",
  install: "Install ↗",
  "open-app": "Open in app ↗",
  "desktop-only": "Desktop only",
};

function Mark({ o }: { o: WalletOption }) {
  const icon = walletIcon(o.name, o.icon);
  if (icon) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={icon} alt="" className="h-10 w-10 rounded-[10px]" />;
  }
  return (
    <span aria-hidden className="grid h-10 w-10 place-items-center rounded-[10px] text-base font-bold text-white" style={{ background: o.color }}>
      {o.name[0]}
    </span>
  );
}

/** Every wallet a visitor can use: connect what is installed, install or open the rest. */
export function WalletOptions({ onDone }: { onDone?: () => void }) {
  const adapter = useWallet();
  const active = useActiveWallet();
  const mobile = typeof navigator !== "undefined" && isMobileUA(navigator.userAgent);
  const pageUrl = typeof window !== "undefined" ? window.location.href : SITE_URL;
  const options = walletOptions(
    adapter.wallets.map((w) => ({
      name: w.adapter.name,
      icon: w.adapter.icon,
      installed: w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable,
    })),
    { mobile, pageUrl, siteUrl: SITE_URL },
  );
  const firstConnect = options.findIndex((o) => o.action === "connect");

  const row = (strong: boolean) =>
    `press flex w-full items-center gap-4 rounded-2xl border px-4 py-3 text-left ${
      strong ? "border-ink bg-paper-deep" : "border-ink/15 hover:border-ink/40 hover:bg-paper-deep/60"
    }`;
  const note = "ml-auto font-mono text-[12px] text-ink-soft sm:text-[13px]";
  return (
    <ul className="mt-3 space-y-3" data-testid="wallet-options">
      {options.map((o, i) => (
        <li key={o.name} data-testid={`wallet-option-${o.name.split(" ")[0].toLowerCase()}`} data-action={o.action}>
          {o.action === "connect" ? (
            <button
              type="button"
              className={row(i === firstConnect)}
              onClick={() => {
                active.selectWallet(o.name);
                onDone?.();
              }}
            >
              <Mark o={o} />
              <span className="text-[18px] font-medium">{o.label}</span>
              <span className={note}>{NOTE[o.action]}</span>
            </button>
          ) : o.href ? (
            <a className={row(false)} href={o.href} target={o.action === "install" ? "_blank" : undefined} rel="noreferrer">
              <Mark o={o} />
              <span className="text-[18px] font-medium">{o.name}</span>
              <span className={note}>{NOTE[o.action]}</span>
            </a>
          ) : (
            <div className={`${row(false)} cursor-default opacity-60`}>
              <Mark o={o} />
              <span className="text-[18px] font-medium">{o.name}</span>
              <span className={note}>{NOTE[o.action]}</span>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Opens the wallet sheet from anywhere (e.g. the trade panel). */
export const openWalletMenu = () => window.dispatchEvent(new Event("crier:open-wallet"));

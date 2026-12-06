"use client";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletReadyState, type WalletName } from "@solana/wallet-adapter-base";
import { SITE_URL } from "@/lib/env";
import { isMobileUA, walletOptions, type WalletOption } from "./options";

const NOTE: Record<WalletOption["action"], string> = {
  connect: "Detected",
  install: "Install",
  "open-app": "Open in app",
  "desktop-only": "Desktop extension only",
};

function Mark({ o }: { o: WalletOption }) {
  if (o.icon) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={o.icon} alt="" className="h-6 w-6 rounded-md" />;
  }
  return (
    <span aria-hidden className="grid h-6 w-6 place-items-center rounded-md text-xs font-bold text-white" style={{ background: o.color }}>
      {o.name[0]}
    </span>
  );
}

/** Every wallet a visitor can use: connect what is installed, install or open the rest. */
export function WalletOptions({ onDone }: { onDone?: () => void }) {
  const adapter = useWallet();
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

  const row = "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-paper";
  return (
    <ul className="mt-2 space-y-0.5" data-testid="wallet-options">
      {options.map((o) => (
        <li key={o.name} data-testid={`wallet-option-${o.name.split(" ")[0].toLowerCase()}`} data-action={o.action}>
          {o.action === "connect" ? (
            <button
              type="button"
              className={row}
              onClick={() => {
                adapter.select(o.name as WalletName);
                onDone?.();
              }}
            >
              <Mark o={o} />
              <span className="flex-1 font-medium">{o.label}</span>
              <span className="text-xs text-ok">{NOTE[o.action]}</span>
            </button>
          ) : o.href ? (
            <a className={row} href={o.href} target={o.action === "install" ? "_blank" : undefined} rel="noreferrer">
              <Mark o={o} />
              <span className="flex-1 font-medium">{o.name}</span>
              <span className="text-xs text-muted">{NOTE[o.action]}</span>
            </a>
          ) : (
            <div className={`${row} cursor-default opacity-60 hover:bg-transparent`}>
              <Mark o={o} />
              <span className="flex-1 font-medium">{o.name}</span>
              <span className="text-xs text-muted">{NOTE[o.action]}</span>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Opens the wallet menu from anywhere (e.g. the trade panel). */
export const openWalletMenu = () => window.dispatchEvent(new Event("crier:open-wallet"));

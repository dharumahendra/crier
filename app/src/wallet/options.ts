/**
 * The wallet choices shown to a visitor. Any Wallet Standard wallet the browser
 * has is offered as "connect"; the four Crier documents are always listed, with
 * an install link on desktop or a link that reopens the page inside the wallet
 * app on a phone (each wallet's documented "browse" deeplink).
 */
export interface KnownWallet {
  name: string;
  /** Lower-case prefix used to match detected adapter names. */
  match: string;
  install: string;
  /** Opens a page in the wallet's in-app browser; null when the mobile app cannot use devnet. */
  browse: ((page: string, ref: string) => string) | null;
  /** Monogram background for wallets not detected (no icon available). */
  color: string;
}

const enc = encodeURIComponent;

export const KNOWN_WALLETS: KnownWallet[] = [
  {
    name: "Solflare",
    match: "solflare",
    install: "https://solflare.com/download",
    browse: (p, r) => `https://solflare.com/ul/v1/browse/${enc(p)}?ref=${enc(r)}`,
    color: "#FC7227",
  },
  {
    name: "Phantom",
    match: "phantom",
    install: "https://phantom.com/download",
    browse: (p, r) => `https://phantom.app/ul/browse/${enc(p)}?ref=${enc(r)}`,
    color: "#AB9FF2",
  },
  {
    name: "Backpack",
    match: "backpack",
    install: "https://backpack.exchange/download",
    browse: (p, r) => `https://backpack.app/ul/v1/browse/${enc(p)}?ref=${enc(r)}`,
    color: "#E33E3F",
  },
  {
    // Solana accounts in MetaMask work on devnet only in the browser extension (MetaMask docs).
    name: "MetaMask",
    match: "metamask",
    install: "https://metamask.io/download",
    browse: null,
    color: "#F6851B",
  },
];

export interface DetectedWallet {
  name: string;
  icon: string;
  installed: boolean;
}

export type WalletAction = "connect" | "install" | "open-app" | "desktop-only";

export interface WalletOption {
  name: string;
  /** What the button says. */
  label: string;
  action: WalletAction;
  icon: string | null;
  color: string;
  href: string | null;
}

export function walletOptions(
  detected: DetectedWallet[],
  ctx: { mobile: boolean; pageUrl: string; siteUrl: string },
): WalletOption[] {
  const known = (name: string) => KNOWN_WALLETS.find((k) => name.toLowerCase().startsWith(k.match));
  const out: WalletOption[] = detected
    .filter((d) => d.installed)
    .map((d) => ({
      name: d.name,
      // Solana Mobile Wallet Adapter (Android Chrome) hands off to an installed wallet app.
      label: d.name === "Mobile Wallet Adapter" ? "Use a wallet app on this phone" : `Connect ${d.name}`,
      action: "connect",
      icon: d.icon,
      color: known(d.name)?.color ?? "#1B1740",
      href: null,
    }));
  for (const k of KNOWN_WALLETS) {
    if (out.some((o) => o.name.toLowerCase().startsWith(k.match))) continue;
    const icon = detected.find((d) => d.name.toLowerCase().startsWith(k.match))?.icon ?? null;
    if (!ctx.mobile) out.push({ name: k.name, label: k.name, action: "install", icon, color: k.color, href: k.install });
    else if (k.browse) out.push({ name: k.name, label: k.name, action: "open-app", icon, color: k.color, href: k.browse(ctx.pageUrl, ctx.siteUrl) });
    else out.push({ name: k.name, label: k.name, action: "desktop-only", icon, color: k.color, href: null });
  }
  return out;
}

export const isMobileUA = (ua: string) => /Android|iPhone|iPad|iPod|Mobile/i.test(ua);

import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Big_Shoulders, Public_Sans } from "next/font/google";
import { WalletRoot } from "@/wallet/WalletContext";
import { WalletChip } from "@/wallet/WalletChip";
import { SITE_URL } from "@/lib/env";
import "./globals.css";

const display = Big_Shoulders({
  subsets: ["latin"],
  weight: ["600", "800", "900"],
  variable: "--font-big-shoulders",
  adjustFontFallback: false,
});
const sans = Public_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-public-sans" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Crier: back or fade a price call", template: "%s | Crier" },
  description:
    "Every crypto price call becomes its own prediction market. Back it or fade it; Pyth settles it on-chain. Solana devnet.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1b1740" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>
        <div role="note" data-testid="devnet-banner" className="bg-brass px-4 py-1.5 text-center text-sm font-medium text-ink">
          Solana devnet: test tokens only, no real money.
        </div>
        <WalletRoot>
          <header className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4">
            <Link href="/" className="font-display text-3xl font-black tracking-tight text-ink">
              Crier
            </Link>
            <nav className="flex items-center gap-1 text-sm sm:gap-3">
              <Link href="/new" className="whitespace-nowrap rounded-full bg-ink px-3 py-1.5 font-semibold text-paper hover:bg-ink-soft">
                Make a call
              </Link>
              <Link href="/callers" className="hidden px-2 py-1.5 text-ink-soft hover:text-ink sm:inline">
                Callers
              </Link>
              <Link href="/stats" className="hidden px-2 py-1.5 text-ink-soft hover:text-ink sm:inline">
                Stats
              </Link>
              <WalletChip />
            </nav>
          </header>
          <main className="mx-auto max-w-3xl px-4 pb-16">{children}</main>
        </WalletRoot>
        <nav className="mx-auto flex max-w-3xl gap-5 px-4 pb-4 text-sm text-ink-soft" aria-label="More">
          <Link href="/" className="hover:text-ink">
            Calls
          </Link>
          <Link href="/callers" className="hover:text-ink">
            Callers
          </Link>
          <Link href="/stats" className="hover:text-ink">
            Traction
          </Link>
          <a href="https://github.com/sparkfun-labs/pm-amm" className="hover:text-ink" target="_blank" rel="noreferrer">
            pm-AMM
          </a>
        </nav>
        <footer className="mx-auto max-w-3xl px-4 pb-10 text-xs leading-relaxed text-muted" data-testid="disclaimer">
          Crier runs on Solana devnet with test tokens (mUSDC) that have no value. It is a hackathon prototype, not
          financial advice, and not available for real-money trading. Binary bets on prices are regulated or illegal in
          many places, including the US and Indonesia. Markets are pm-AMM pools; outcomes are settled from Pyth price
          accounts on-chain.
        </footer>
      </body>
    </html>
  );
}

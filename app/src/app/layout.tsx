import type { Metadata, Viewport } from "next";
import { Archivo, Caveat, Fraunces, Inter, Inter_Tight, JetBrains_Mono } from "next/font/google";
import { WalletRoot } from "@/wallet/WalletContext";
import { SiteChrome, SiteFooter } from "@/components/SiteChrome";
import { Toaster } from "@/components/Toast";
import { SITE_URL } from "@/lib/env";
import "./globals.css";

const display = Inter_Tight({ subsets: ["latin"], weight: ["600", "700", "800", "900"], variable: "--font-inter-tight" });
const sans = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-jetbrains" });
// Hero-only faces: not preloaded so they never compete with the first paint elsewhere.
const wide = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", preload: false });
const serif = Fraunces({ subsets: ["latin"], style: ["italic"], axes: ["SOFT", "WONK"], variable: "--font-fraunces", preload: false });
// Hand-written notes in the landing hero.
const hand = Caveat({ subsets: ["latin"], weight: ["500"], variable: "--font-caveat", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Crier: back or fade a price call", template: "%s | Crier" },
  description:
    "Every crypto price call becomes its own prediction market. Back it or fade it; Pyth settles it on-chain. Solana devnet.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#000000" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable} ${wide.variable} ${serif.variable} ${hand.variable}`}>
      <body>
        <WalletRoot>
          <SiteChrome />
          <main>{children}</main>
          <SiteFooter />
          <Toaster />
        </WalletRoot>
      </body>
    </html>
  );
}

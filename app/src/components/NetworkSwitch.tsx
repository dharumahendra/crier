"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Devnet / Mainnet toggle. Crier only runs on devnet: choosing Mainnet changes nothing
 * and explains that it is coming soon.
 */
export function NetworkSwitch({ className = "", align = "right" }: { className?: string; align?: "left" | "right" }) {
  const [soon, setSoon] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const showSoon = () => {
    setSoon(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSoon(false), 3500);
  };

  const seg = "rounded-full px-3 py-1 font-mono text-[12px] font-bold tracking-[0.08em] uppercase transition-colors";
  return (
    <div className={`relative ${className}`} data-testid="network-switch">
      <div role="radiogroup" aria-label="Network" className="flex items-center gap-0.5 rounded-full border border-current/25 p-0.5">
        <button type="button" role="radio" aria-checked="true" className={`${seg} bg-accent text-ink`}>
          Devnet
        </button>
        <button
          type="button"
          role="radio"
          aria-checked="false"
          onClick={showSoon}
          className={`${seg} opacity-70 hover:opacity-100`}
          data-testid="network-mainnet"
        >
          Mainnet
        </button>
      </div>
      {soon && (
        <div
          role="status"
          data-testid="mainnet-soon"
          className={`drop-in absolute top-full z-30 mt-2 w-64 rounded-2xl border border-accent/70 bg-ink p-4 text-left text-paper shadow-[0_20px_50px_-20px_rgb(0_0_0/0.6)] ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          <p className="font-mono text-[11px] font-bold tracking-[0.12em] text-accent uppercase">Mainnet · coming soon</p>
          <p className="mt-1.5 text-[14px] leading-snug text-paper/80">
            Crier runs on Solana devnet with test mUSDC for now. Real-money markets are not available.
          </p>
        </div>
      )}
    </div>
  );
}

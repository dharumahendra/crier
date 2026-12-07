import { Star } from "./ui";
import { shortAddr } from "./format";

/** ↗ BACK / ↘ FADE pill: Back is always accent, Fade always amber. */
export function SideChip({ side, className = "" }: { side: "back" | "fade"; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 font-mono text-[12px] font-bold text-ink ${side === "back" ? "bg-accent" : "bg-fade"} ${className}`}
    >
      {side === "back" ? "↗ BACK" : "↘ FADE"}
    </span>
  );
}

const TAG_COLORS = ["text-accent", "text-fade", "text-ink", "text-rust", "text-ok", "text-muted"];

/** Stable starburst colour per wallet, so the same trader reads the same everywhere. */
export function walletColor(address: string): string {
  let h = 0;
  for (let i = 0; i < address.length; i++) h = (h * 31 + address.charCodeAt(i)) >>> 0;
  return TAG_COLORS[h % TAG_COLORS.length];
}

/** Identicon + short address, with "team" / "you" labels. */
export function WalletTag({ address, team = false, you = false, dark = false }: { address: string; team?: boolean; you?: boolean; dark?: boolean }) {
  const color = walletColor(address);
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[13px]">
      <Star spikes={10} className={`h-4 w-4 ${dark && color === "text-ink" ? "text-paper" : color}`} />
      {shortAddr(address)}
      {team && <span className={`rounded-full px-1.5 text-[11px] ${dark ? "bg-white/10" : "bg-paper"}`}>team</span>}
      {you && <span className="rounded-full bg-ink px-1.5 text-[11px] text-paper">you</span>}
    </span>
  );
}

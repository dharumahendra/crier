import { pct } from "./format";

/** The crowd's odds on the call: YES (Back) against NO (Fade). */
export function OddsBar({
  yes,
  tone = "orange",
  size = "lg",
  sides = false,
}: {
  yes: number;
  tone?: "orange" | "dark" | "light";
  size?: "sm" | "lg";
  /** Label as BACK / FADE (page 02 v2 trade panel) instead of YES / NO. */
  sides?: boolean;
}) {
  const y = Math.min(0.99, Math.max(0.01, yes));
  const colors = {
    orange: { yes: "text-ink", no: "text-ink/45", fill: "bg-ink", rest: "bg-paper/45" },
    dark: { yes: "text-paper", no: "text-fade", fill: "bg-paper", rest: "bg-fade" },
    light: { yes: "text-ink", no: "text-ink/45", fill: "bg-ink", rest: "bg-ink/15" },
  }[tone];
  return (
    <div>
      <div className={`display flex items-baseline justify-between gap-3 whitespace-nowrap ${size === "lg" ? (sides ? "text-[34px] sm:text-[38px]" : "text-[40px] sm:text-[52px]") : "text-2xl"}`}>
        <span className={colors.yes}>{pct(y)} {sides ? "BACK" : "YES"}</span>
        <span className={colors.no}>{pct(1 - y)} {sides ? "FADE" : "NO"}</span>
      </div>
      <div
        className={`mt-3 flex overflow-hidden rounded-full ${size === "lg" ? "h-2.5" : "h-1.5"}`}
        role="img"
        aria-label={`Back ${pct(y)}, Fade ${pct(1 - y)}`}
      >
        <div className={`${colors.fill} transition-[width] duration-500 ease-[cubic-bezier(.16,1,.3,1)]`} style={{ width: `${y * 100}%` }} />
        <div className={`${colors.rest} flex-1`} />
      </div>
    </div>
  );
}

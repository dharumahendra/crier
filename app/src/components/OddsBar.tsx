import { pct } from "./format";

/** Back (YES) vs Fade (NO) split; the crowd's current odds on the call. */
export function OddsBar({ yes, size = "md" }: { yes: number; size?: "sm" | "md" }) {
  const y = Math.min(0.99, Math.max(0.01, yes));
  return (
    <div className={size === "sm" ? "text-xs" : "text-sm"}>
      <div className="flex justify-between font-semibold">
        <span className="text-back">Back {pct(y)}</span>
        <span className="text-fade">Fade {pct(1 - y)}</span>
      </div>
      <div
        className={`mt-1 flex overflow-hidden rounded-full ${size === "sm" ? "h-1.5" : "h-2.5"}`}
        role="img"
        aria-label={`Back ${pct(y)}, Fade ${pct(1 - y)}`}
      >
        <div className="bg-back" style={{ width: `${y * 100}%` }} />
        <div className="bg-fade" style={{ width: `${(1 - y) * 100}%` }} />
      </div>
    </div>
  );
}

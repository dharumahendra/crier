import Link from "next/link";
import { MIN_SETTLED_FOR_SCORE, type CallerScore } from "@crier/core";

export const EDGE_HELP = "How much more often this caller is right than the market expected when each call opened.";
export const CONTRARIAN_HELP = "Calls that hit even though the market gave them under 50% when they opened.";
const NEEDS = `Needs ${MIN_SETTLED_FOR_SCORE} settled calls`;

export const fmtEdge = (pts: number | null) => (pts === null ? "–" : `${pts >= 0 ? "+" : "−"}${Math.abs(Math.round(pts))} pts`);
export const fmtHit = (rate: number | null) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);

/** "75% hit · +18 pts edge · 4 contrarian" */
export function ScorePills({ score, dark = false }: { score: CallerScore; dark?: boolean }) {
  const pill = `num inline-flex items-baseline gap-1.5 rounded-full px-3.5 py-1.5 text-[14px] ${dark ? "bg-white/10 text-paper" : "bg-paper-deep text-ink"}`;
  const label = dark ? "text-paper/60" : "text-muted";
  const items: [string, string, string][] = [
    [fmtHit(score.hitRate), "hit", score.hitRate === null ? NEEDS : "Settled calls that hit"],
    [fmtEdge(score.edgePts), "edge", score.edgePts === null ? NEEDS : EDGE_HELP],
    [String(score.contrarian), "contrarian", CONTRARIAN_HELP],
  ];
  return (
    <ul className="flex flex-wrap gap-2" data-testid="score-pills">
      {items.map(([v, k, help]) => (
        <li key={k} className={pill} title={help}>
          <span className="font-bold">{v}</span>
          <span className={`text-[12px] ${label}`}>{k}</span>
        </li>
      ))}
    </ul>
  );
}

/** Newest result first: ink = hit, amber = missed, faint = stale. */
export function ResultDots({ score, size = 8 }: { score: CallerScore; size?: number }) {
  if (score.recent.length === 0) return <span className="text-muted">–</span>;
  return (
    <span className="inline-flex items-center gap-1" aria-label={`Last ${score.recent.length} results`}>
      {score.recent.map((r) => (
        <Link
          key={r.call}
          href={`/c/${r.call}`}
          title={`${r.headline}: ${r.result === "won" ? "hit" : r.result === "lost" ? "missed" : "stale"}`}
          style={{ width: size, height: size }}
          className={`inline-block rounded-full ${r.result === "won" ? "bg-ink" : r.result === "lost" ? "bg-fade" : "bg-ink/20"}`}
        />
      ))}
    </span>
  );
}

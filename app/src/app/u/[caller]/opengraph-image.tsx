import { ImageResponse } from "next/og";
import { PublicKey } from "@solana/web3.js";
import { callerAuthorityUsdc, callerScore, formatEdge, tokenAmount, toUsdc } from "@crier/core";
import { getSnapshot, withRpc } from "@/lib/server/chain";
import { HOUSE_CALLER, SITE_URL } from "@/lib/env";
import { ACCENT, FADE, INK, Mark, MUTED, OG_SIZE, ogFonts, PAPER } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "A caller's record on Crier";

/** B2: record card, shared from the caller's profile. */
export default async function Image({ params }: { params: Promise<{ caller: string }> }) {
  const { caller } = await params;
  const snap = await getSnapshot().catch(() => null);
  const score = callerScore(caller, snap?.calls ?? []);
  const rec = snap?.callers[caller];
  let earned: number | null = null;
  try {
    const info = await withRpc((c) => c.getAccountInfo(callerAuthorityUsdc(new PublicKey(caller))));
    earned = toUsdc(tokenAmount(info?.data) ?? 0n) + toUsdc(BigInt(rec?.feesWithdrawn ?? "0"));
  } catch {
    earned = null;
  }
  const { D, M, fonts } = await ogFonts();
  const name = caller === HOUSE_CALLER ? "Crier house" : `${caller.slice(0, 4)}…${caller.slice(-4)}`;
  const host = SITE_URL.replace(/^https?:\/\//, "");
  const stat = (value: string, label: string, color = PAPER) => (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <span style={{ fontFamily: D, fontSize: 88, lineHeight: 1, letterSpacing: -4, color }}>{value}</span>
      <span style={{ fontSize: 24, color: MUTED, marginTop: 8 }}>{label}</span>
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: INK, color: PAPER, padding: "60px 64px 54px", fontFamily: M, position: "relative" }}>
        <div style={{ position: "absolute", right: -120, top: -120, display: "flex", opacity: 0.9 }}>
          <Mark color={ACCENT} size={420} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <Mark color={ACCENT} />
          <span style={{ fontFamily: D, fontSize: 44, letterSpacing: -2 }}>crier</span>
          <span style={{ fontSize: 22, color: MUTED, marginLeft: 12 }}>devnet</span>
        </div>

        <span style={{ fontFamily: D, fontSize: 104, letterSpacing: -5, lineHeight: 1, marginTop: 56 }}>{name}</span>

        <div style={{ display: "flex", gap: 72, marginTop: 40 }}>
          {stat(`${score.won}–${score.lost}`, "hit–missed")}
          {stat(score.hitRate === null ? "–" : `${Math.round(score.hitRate * 100)}%`, "hit rate", ACCENT)}
          {stat(formatEdge(score.edgePts), "pts edge vs market")}
        </div>

        <div style={{ display: "flex", gap: 12, marginTop: 40 }}>
          {score.recent.map((r) => (
            <div key={r.call} style={{ width: 26, height: 26, borderRadius: 999, background: r.result === "won" ? PAPER : r.result === "lost" ? FADE : "#3b3833" }} />
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: "auto", gap: 24 }}>
          <span style={{ fontSize: 22, color: MUTED, whiteSpace: "nowrap" }}>
            {earned !== null ? `${earned.toFixed(2)} mUSDC earned in fees` : "Settled by Pyth on Solana"}
          </span>
          <span style={{ fontSize: 22, color: ACCENT, whiteSpace: "nowrap" }}>Back or fade my next call → {host}</span>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}

import { ImageResponse } from "next/og";
import { PublicKey } from "@solana/web3.js";
import { fetchCallView } from "@crier/core";
import { getSnapshot, withRpc } from "@/lib/server/chain";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "A price call on Crier";

let fontCache: ArrayBuffer | null | undefined;
/** Big Shoulders 900 from Google Fonts (TTF); falls back to the default face if unreachable. */
async function displayFont(): Promise<ArrayBuffer | null> {
  if (fontCache !== undefined) return fontCache;
  try {
    const css = await (
      await fetch("https://fonts.googleapis.com/css2?family=Big+Shoulders:wght@900", { headers: { "user-agent": "Mozilla/4.0" } })
    ).text();
    const url = css.match(/src: url\(([^)]+)\) format\('(?:truetype|opentype)'\)/)?.[1];
    fontCache = url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    fontCache = null;
  }
  return fontCache;
}

const fmtTime = (s: number) => {
  const left = s - Math.floor(Date.now() / 1000);
  if (left <= 0) return "Ended";
  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
};

export default async function Image({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const snap = await getSnapshot().catch(() => null);
  let call = snap?.calls.find((c) => c.address === address) ?? null;
  if (!call) call = (await withRpc((c) => fetchCallView(c, new PublicKey(address))).catch(() => null))?.call ?? null;
  const caller = call ? snap?.callers[call.caller] : undefined;
  const font = await displayFont();
  const yes = call?.yesPrice ?? null;
  const status =
    call?.phase === "resolved" ? (call.outcome === "yes" ? "Call hit" : "Call missed") : call ? fmtTime(call.endTs) : "";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#eef1f6", color: "#1b1740", padding: "56px 64px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30 }}>
          <span style={{ fontFamily: font ? "Display" : "sans-serif", fontSize: 48 }}>Crier</span>
          <span style={{ background: "#f2b33d", padding: "6px 18px", borderRadius: 999, fontSize: 24 }}>Solana devnet, test tokens</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 50, flexGrow: 1 }}>
          <span style={{ fontSize: 28, color: "#3a3660" }}>
            {call ? `Called by ${call.caller.slice(0, 4)}…${call.caller.slice(-4)}${caller ? `, record ${caller.callsWon}–${caller.callsLost}` : ""}` : ""}
          </span>
          <span style={{ fontFamily: font ? "Display" : "sans-serif", fontSize: 124, lineHeight: 0.92, marginTop: 10 }}>
            {call ? call.headline : "Crier"}
          </span>
          <span style={{ fontSize: 34, marginTop: 18 }}>{status}</span>
        </div>
        {yes !== null ? (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 36, fontWeight: 700 }}>
              <span style={{ color: "#2747f5" }}>Back {Math.round(yes * 100)}%</span>
              <span style={{ color: "#e0336b" }}>Fade {100 - Math.round(yes * 100)}%</span>
            </div>
            <div style={{ display: "flex", height: 22, borderRadius: 999, overflow: "hidden", marginTop: 10 }}>
              <div style={{ width: `${yes * 100}%`, background: "#2747f5" }} />
              <div style={{ width: `${(1 - yes) * 100}%`, background: "#e0336b" }} />
            </div>
          </div>
        ) : (
          <span style={{ fontSize: 32, color: "#3a3660" }}>Back it or fade it. Pyth settles it on-chain.</span>
        )}
      </div>
    ),
    { ...size, fonts: font ? [{ name: "Display", data: font, weight: 900, style: "normal" }] : undefined },
  );
}

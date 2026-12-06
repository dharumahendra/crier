import { ImageResponse } from "next/og";
import { PublicKey } from "@solana/web3.js";
import { fetchCallView, formatUsd } from "@crier/core";
import { getSnapshot, withRpc } from "@/lib/server/chain";
import { HOUSE_CALLER, SITE_URL } from "@/lib/env";
import { etDeadline } from "@/components/format";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "A price call on Crier";

const INK = "#000000";
const PAPER = "#F2EEE6";
const ACCENT = "#FF6000";
const FADE = "#FFA559";

const fonts = new Map<string, Promise<ArrayBuffer | null>>();
/** A static TTF from Google Fonts (old user agent gets truetype); null if unreachable. */
function googleFont(family: string, weight: number): Promise<ArrayBuffer | null> {
  const key = `${family}:${weight}`;
  if (!fonts.has(key))
    fonts.set(
      key,
      (async () => {
        try {
          const css = await (
            await fetch(`https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weight}`, {
              headers: { "user-agent": "Mozilla/4.0" },
              cache: "force-cache",
            })
          ).text();
          const url = css.match(/src: url\(([^)]+)\) format\('(?:truetype|opentype)'\)/)?.[1];
          if (!url) throw new Error("no truetype url");
          return await (await fetch(url, { cache: "force-cache" })).arrayBuffer();
        } catch (e) {
          console.error(`og font ${key}:`, e);
          fonts.delete(key); // retry on the next render
          return null;
        }
      })(),
    );
  return fonts.get(key)!;
}

const endsIn = (endTs: number) => {
  const left = endTs - Math.floor(Date.now() / 1000);
  if (left <= 0) return "AWAITING PYTH";
  const d = Math.floor(left / 86_400);
  const h = Math.floor((left % 86_400) / 3600);
  const m = Math.floor((left % 3600) / 60);
  return `ENDS IN ${d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`}`;
};

function Megaphone({ color }: { color: string }) {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3.5 10.2v3.6c0 .6.4 1 1 1h2.2L16 19.5V4.5L6.7 9.2H4.5c-.6 0-1 .4-1 1Z" />
      <path d="M7 14.8l1.4 4.3a1.6 1.6 0 0 0 3-.9L10.6 16" />
      <path d="M19.5 9.5a3.4 3.4 0 0 1 0 5" />
    </svg>
  );
}

export default async function Image({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const snap = await getSnapshot().catch(() => null);
  let call = snap?.calls.find((c) => c.address === address) ?? null;
  if (!call) call = (await withRpc((c) => fetchCallView(c, new PublicKey(address))).catch(() => null))?.call ?? null;
  const rec = call ? snap?.callers[call.caller] : undefined;
  const [display, mono, monoBold] = await Promise.all([
    googleFont("Inter Tight", 900),
    googleFont("JetBrains Mono", 400),
    googleFont("JetBrains Mono", 700),
  ]);
  const D = display ? "Display" : "sans-serif";
  const M = mono ? "Mono" : "monospace";

  const resolved = call?.phase === "resolved" && !call.adminResolved;
  const hit = resolved && call?.outcome === "yes";
  const yes = call?.yesPrice ?? null;
  const name = call ? (call.caller === HOUSE_CALLER ? "Crier house" : `${call.caller.slice(0, 4)}…${call.caller.slice(-4)}`) : "";
  const pill = !call
    ? null
    : resolved
      ? { text: hit ? `✓ CALLED IT · YES` : `✗ MISSED · NO`, bg: FADE }
      : call.phase === "stale" || call.phase === "voidable" || call.phase === "resolved"
        ? { text: "NO PRICE IN WINDOW", bg: FADE }
        : { text: endsIn(call.endTs), bg: ACCENT };
  const settled = (rec?.callsWon ?? 0) + (rec?.callsLost ?? 0);
  const host = SITE_URL.replace(/^https?:\/\//, "");

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: INK, color: PAPER, padding: "64px 64px 56px", fontFamily: M }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <Megaphone color={resolved ? FADE : ACCENT} />
            <span style={{ fontFamily: D, fontSize: 44, letterSpacing: -2 }}>crier</span>
          </div>
          {pill && (
            <span style={{ display: "flex", background: pill.bg, color: INK, padding: "12px 26px", borderRadius: 999, fontSize: 26, fontWeight: 700 }}>
              {pill.text}
            </span>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 72, flexGrow: 1 }}>
          <span style={{ fontSize: 28, color: resolved ? PAPER : "#9a948b" }}>{call ? `${name} calls` : "Solana devnet"}</span>
          <span style={{ fontFamily: D, fontSize: call && call.headline.length > 16 ? 84 : 96, lineHeight: 0.95, letterSpacing: -4, marginTop: 18 }}>
            {call ? call.headline : "Call it. Back it. Fade it."}
          </span>
          {call && (
            <span style={{ fontFamily: D, fontSize: call.headline.length > 16 ? 84 : 96, lineHeight: 0.95, letterSpacing: -4 }}>
              by {etDeadline(call.endTs)}
            </span>
          )}
        </div>

        {call && resolved ? (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <span style={{ fontSize: 26, fontWeight: 700 }}>
                Settled {call.resolvedPrice !== null ? formatUsd(call.resolvedPrice) : ""} · Pyth {call.asset}/USD
              </span>
              <span style={{ fontSize: 24 }}>
                Record {rec?.callsWon ?? 0}–{rec?.callsLost ?? 0}
                {settled > 0 && rec?.winRate != null ? ` · ${Math.round(rec.winRate * 100)}% hit rate` : ""}
              </span>
            </div>
            <span style={{ fontSize: 24 }}>{host}</span>
          </div>
        ) : (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
            {yes !== null ? (
              <div style={{ display: "flex", flexDirection: "column", width: 420 }}>
                <span style={{ fontSize: 26, fontWeight: 700 }}>
                  {Math.round(yes * 100)}% Back · {100 - Math.round(yes * 100)}% Fade
                </span>
                <div style={{ display: "flex", height: 14, borderRadius: 999, overflow: "hidden", marginTop: 16, background: FADE }}>
                  <div style={{ width: `${yes * 100}%`, background: PAPER }} />
                </div>
              </div>
            ) : (
              <span style={{ fontSize: 24, color: "#9a948b" }}>Settled on-chain from Pyth · devnet test tokens</span>
            )}
            <span style={{ fontSize: 24, color: ACCENT, whiteSpace: "nowrap" }}>Back it or fade it → {host}</span>
          </div>
        )}
      </div>
    ),
    {
      ...size,
      // An empty list would replace the built-in font, so pass undefined when nothing loaded.
      fonts: display || mono ? [
        ...(display ? [{ name: "Display", data: display, weight: 900 as const, style: "normal" as const }] : []),
        ...(mono ? [{ name: "Mono", data: mono, weight: 400 as const, style: "normal" as const }] : []),
        ...(monoBold ? [{ name: "Mono", data: monoBold, weight: 700 as const, style: "normal" as const }] : []),
      ] : undefined,
    },
  );
}

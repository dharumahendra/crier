import { CRIER_MARK_PATH } from "@/components/ui";

/** Shared by the Open Graph cards (calls and caller records). */
export const OG_SIZE = { width: 1200, height: 630 };
export const INK = "#000000";
export const PAPER = "#F2EEE6";
export const ACCENT = "#FF6000";
export const FADE = "#FFA559";
export const MUTED = "#9a948b";

const fonts = new Map<string, Promise<ArrayBuffer | null>>();
/** A static TTF from Google Fonts (old user agent gets truetype); null if unreachable. */
export function googleFont(family: string, weight: number): Promise<ArrayBuffer | null> {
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

/** Display + mono fonts, and the family names to use (fallbacks when a font failed to load). */
export async function ogFonts() {
  const [display, mono, monoBold] = await Promise.all([
    googleFont("Inter Tight", 900),
    googleFont("JetBrains Mono", 400),
    googleFont("JetBrains Mono", 700),
  ]);
  return {
    D: display ? "Display" : "sans-serif",
    M: mono ? "Mono" : "monospace",
    // An empty list would replace the built-in font, so pass undefined when nothing loaded.
    fonts:
      display || mono
        ? [
            ...(display ? [{ name: "Display", data: display, weight: 900 as const, style: "normal" as const }] : []),
            ...(mono ? [{ name: "Mono", data: mono, weight: 400 as const, style: "normal" as const }] : []),
            ...(monoBold ? [{ name: "Mono", data: monoBold, weight: 700 as const, style: "normal" as const }] : []),
          ]
        : undefined,
  };
}

export function Mark({ color, size = 44 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 192 192">
      <path d={CRIER_MARK_PATH} fill={color} />
    </svg>
  );
}

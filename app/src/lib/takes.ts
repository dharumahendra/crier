import { hashThesis } from "@crier/core";

/** B4: thesis and takes are short plain text: no links, no HTML (rendered as text). */
export const MAX_TEXT = 280;

const LINK = /(https?:\/\/|www\.|t\.me\/|discord\.gg\/|bit\.ly\/|\b[a-z0-9-]+\.(com|io|xyz|net|org|gg|me|app|fun|link|ly)\b\/?)/i;
// Short list of slurs; reports and moderators handle the rest.
const BLOCKED = /\b(retard(ed)?|n[i1]gg(er|a)|f[a@]gg?ot|k[i1]ke|tr[a@]nny)\b/i;

export type Cleaned = { ok: true; text: string } | { ok: false; error: string };

export function cleanText(raw: string): Cleaned {
  const text = String(raw ?? "")
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!text) return { ok: false, error: "Write something first." };
  if (text.length > MAX_TEXT) return { ok: false, error: `Keep it under ${MAX_TEXT} characters.` };
  if (LINK.test(text)) return { ok: false, error: "Links are not allowed." };
  if (BLOCKED.test(text)) return { ok: false, error: "Please keep it civil." };
  return { ok: true, text };
}

/** The thesis text is the caller's only if its SHA-256 equals Call.thesis_hash on-chain (hex). */
export async function thesisMatches(text: string, onchainHex: string): Promise<boolean> {
  if (/^0+$/.test(onchainHex)) return false;
  const h = [...(await hashThesis(text))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return h === onchainHex.toLowerCase();
}

const tokens = (raw: bigint) => (Number(raw) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 2 });

/** Which side a writer is on, from their YES/NO balances when they post. */
export function sideFromBalance(yesRaw: bigint, noRaw: bigint): { side: "back" | "fade" | "none"; holding: string } {
  if (yesRaw === 0n && noRaw === 0n) return { side: "none", holding: "" };
  return yesRaw >= noRaw ? { side: "back", holding: `${tokens(yesRaw)} YES` } : { side: "fade", holding: `${tokens(noRaw)} NO` };
}

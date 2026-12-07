import type { CallView } from "@crier/core";
import type { NotifyEvent } from "./events";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const pct = (p: number | null) => (p === null ? "–" : `${Math.round(p * 100)}%`);

export interface Holding {
  yes: number;
  no: number;
}

/** Plain-text Telegram messages (no Markdown: nothing to escape). */
export function messageFor(e: NotifyEvent, site: string, ctx: { holding?: Holding; follower?: boolean }): string {
  const c: CallView = e.call;
  const url = `${site}/c/${c.address}`;
  const by = `by ${short(c.caller)}`;
  switch (e.type) {
    case "call_created":
      return `New call ${by}: ${c.headline}. Opens at ${pct(c.yesPrice)} YES.\nBack it or fade it: ${url}`;
    case "call_ending": {
      const h = ctx.holding;
      const pos = h && (h.yes > 0 || h.no > 0) ? ` You hold ${h.yes > 0 ? `${h.yes.toFixed(2)} YES` : ""}${h.yes > 0 && h.no > 0 ? " and " : ""}${h.no > 0 ? `${h.no.toFixed(2)} NO` : ""}.` : "";
      return `15 minutes left: ${c.headline} (${by}), now ${pct(c.yesPrice)} YES.${pos}\n${url}`;
    }
    case "call_resolved": {
      const h = ctx.holding;
      const won = h ? (c.outcome === "yes" ? h.yes : h.no) : 0;
      const head = `Settled ${c.outcome.toUpperCase()}: ${c.headline} (${by}).`;
      if (won > 0) return `${head} You won ${won.toFixed(2)} mUSDC. Claim it: ${site}/me`;
      if (h && (h.yes > 0 || h.no > 0)) return `${head} Your side missed this time.\n${url}`;
      return `${head}\n${url}`;
    }
  }
}

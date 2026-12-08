import type { CallView } from "@crier/core";
import type { NotifyEvent } from "./events";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const pct = (p: number | null) => (p === null ? "–" : `${Math.round(p * 100)}%`);
const amt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));
/** Telegram HTML: only &, < and > need escaping in text. */
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const byDay = (ts: number) => new Date(ts * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });

export interface Holding {
  yes: number;
  no: number;
}

/** A row of inline buttons: a URL to open, or callback data the bot answers. */
export type Button = { text: string; url: string } | { text: string; data: string };
/** One Telegram message, sent with parse_mode HTML. */
export interface Reply {
  text: string;
  buttons?: Button[][];
}

/** Message templates from the design asset "Telegram bot messages" (§4.9). */
export function messageFor(e: NotifyEvent, site: string, ctx: { holding?: Holding; follower?: boolean }): Reply {
  const c: CallView = e.call;
  const url = `${site}/c/${c.address}`;
  const open = { text: "Open call", url };
  const by = `by ${short(c.caller)}`;
  const head = esc(c.headline);
  switch (e.type) {
    case "call_created":
      return { text: `📣 <b>New call ${by}</b>\n${head} by ${byDay(c.endTs)}. Opens at ${pct(c.yesPrice)} YES.`, buttons: [[{ text: "Back it or fade it", url }]] };
    case "call_ending": {
      const h = ctx.holding;
      const pos =
        h && (h.yes > 0 || h.no > 0)
          ? ` You hold ${h.yes > 0 ? `↑ Back ${amt(h.yes)}` : ""}${h.yes > 0 && h.no > 0 ? " and " : ""}${h.no > 0 ? `↓ Fade ${amt(h.no)}` : ""}.`
          : "";
      return { text: `⏳ <b>15 minutes left: ${head}</b>\nNow ${pct(c.yesPrice)} YES (${by}).${pos}`, buttons: [[open]] };
    }
    case "call_resolved": {
      const h = ctx.holding;
      const title = (verdict: string) => `<b>Settled: ${head} by ${byDay(c.endTs)}${verdict}</b>`;
      if (!h || (h.yes === 0 && h.no === 0)) return { text: `🏁 ${title(` — ${c.outcome.toUpperCase()}`)}`, buttons: [[open]] };
      const yesWon = c.outcome === "yes";
      const won = yesWon ? h.yes : h.no;
      const side = (yes: boolean, n: number) => `${yes ? "↑ Back" : "↓ Fade"} ${amt(n)}`;
      if (won > 0)
        return {
          text: `🎯 ${title(" — RIGHT")}\nYour ${side(yesWon, won)} pays ${won.toFixed(2)} mUSDC.`,
          buttons: [[{ text: "Claim now", url: `${site}/me` }, open]],
        };
      const lost = yesWon ? h.no : h.yes;
      return { text: `🫧 ${title(" — WRONG")}\nYour ${side(!yesWon, lost)} settled at 0.`, buttons: [[open]] };
    }
  }
}

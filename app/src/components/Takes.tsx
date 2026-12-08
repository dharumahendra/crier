"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { CallView } from "@crier/core";
import type { Take } from "@/lib/server/social";
import { cleanText, MAX_TEXT, sideFromBalance } from "@/lib/takes";
import { postSigned, signAction } from "@/lib/signed";
import { useActiveWallet } from "@/wallet/WalletContext";
import { tapeAge } from "@/lib/tape";
import { useNow } from "./hooks";
import { useHolding } from "./CallerStake";
import { SidePill } from "./kit";
import { shortAddr } from "./format";
import { HOUSE_CALLER } from "@/lib/env";
import { Icon } from "./ui";

export type TakeView = Take & { agree: number; disagree: number };
export interface Social {
  thesis: string | null;
  takes: TakeView[];
}

/** B4: thesis + takes for one call, refreshed every 20 s. */
export function useSocial(call: string) {
  const [data, setData] = useState<Social | null>(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/calls/${call}/social`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setData(await r.json());
  }, [call]);
  useEffect(() => {
    void load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [load]);
  return { data, reload: load };
}

/** The caller's reason, verified against the hash they signed into the call. */
export function ThesisQuote({ thesis, hash }: { thesis: string | null; hash: string }) {
  if (!thesis) return null;
  return (
    <figure className="mt-7 max-w-3xl border-l-4 border-accent pl-6" data-testid="thesis-quote">
      <blockquote className="hero-serif text-[24px] leading-snug whitespace-pre-line sm:text-[32px]">“{thesis}”</blockquote>
      <figcaption
        className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-[11px] tracking-[0.12em] text-ok uppercase"
        title="The SHA-256 of this text equals the thesis hash stored in the call account on Solana."
      >
        <Icon name="checkCircle" className="h-4 w-4" />
        <span>
          <span className="normal-case">matches the on-chain hash</span> · {hash.slice(0, 4)}…{hash.slice(-4)}
        </span>
      </figcaption>
    </figure>
  );
}

type Filter = "top" | "new" | "back" | "fade";
const FILTERS: [Filter, string][] = [
  ["top", "Top"],
  ["new", "New"],
  ["back", "Backers"],
  ["fade", "Faders"],
];
const PAGE = 5;

const initials = (address: string) => address.slice(0, 2).toUpperCase();

function Avatar({ address, caller }: { address: string; caller: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full font-mono text-[10px] font-bold ${caller ? "bg-accent text-ink" : "bg-ink text-paper"}`}
    >
      {initials(address)}
    </span>
  );
}

export function Takes({ call, social, onPosted }: { call: CallView; social: Social | null; onPosted: () => void }) {
  const wallet = useActiveWallet();
  const now = useNow(15_000);
  const me = wallet.publicKey?.toBase58() ?? null;
  const { bal } = useHolding(me, call.market, 30_000);
  const mySide = bal ? sideFromBalance(bal.yesRaw, bal.noRaw) : null;
  const [filter, setFilter] = useState<Filter>("top");
  const [shown, setShown] = useState(PAGE);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reported, setReported] = useState<Set<string>>(new Set());
  const [myVotes, setMyVotes] = useState<Record<string, "agree" | "disagree" | "none">>({});
  const [reportError, setReportError] = useState<string | null>(null);
  const open = call.phase === "live";
  const all = social?.takes ?? [];
  const mostAgreed = useMemo(() => {
    const best = [...all].sort((a, b) => b.agree - a.agree)[0];
    return best && best.agree > 0 ? best.id : null;
  }, [all]);
  const takes = useMemo(() => {
    const list = all.filter((t) => filter === "top" || filter === "new" || t.side === filter);
    return filter === "top" ? [...list].sort((a, b) => b.agree - b.disagree - (a.agree - a.disagree) || b.ts - a.ts) : list;
  }, [all, filter]);

  const post = async () => {
    const c = cleanText(text);
    if (!c.ok) return setError(c.error);
    setBusy(true);
    setError(null);
    try {
      await postSigned("/api/takes", await signAction(wallet, "take", { call: call.address, text: c.text }));
      setText("");
      onPosted();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const patch = async (action: string, payload: Record<string, string>) => {
    const signed = await signAction(wallet, action, { call: call.address, ...payload });
    const r = await fetch("/api/takes", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(signed) });
    const j = (await r.json().catch(() => ({}))) as { error?: string; vote?: "agree" | "disagree" | "none" };
    if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
    return j;
  };
  const report = async (id: string) => {
    setReportError(null);
    try {
      await patch("report-take", { id });
      setReported((s) => new Set(s).add(id));
      onPosted(); // reload: the take may now be hidden
    } catch (e) {
      setReportError((e as Error).message);
    }
  };
  const vote = async (id: string, v: "agree" | "disagree") => {
    setReportError(null);
    try {
      const j = await patch("vote-take", { id, vote: v });
      setMyVotes((m) => ({ ...m, [id]: j.vote ?? "none" }));
      onPosted();
    } catch (e) {
      setReportError((e as Error).message);
    }
  };

  const act = "inline-flex items-center gap-1.5 font-mono text-[12px] tracking-[0.06em] text-muted hover:text-ink disabled:opacity-50";
  return (
    <section aria-label="Takes" data-testid="takes">
      <p className="font-mono text-[12px] font-bold tracking-[0.14em] text-accent uppercase">Takes · {all.length}</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <h2 className="display text-[40px] sm:text-[48px]">What the room thinks.</h2>
        <div role="tablist" aria-label="Sort and filter takes" className="flex rounded-full bg-paper-deep p-1">
          {FILTERS.map(([f, label]) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              onClick={() => {
                setFilter(f);
                setShown(PAGE);
              }}
              className={`press min-h-10 rounded-full px-4 text-[15px] font-medium ${filter === f ? "bg-ink text-paper" : "hover:bg-ink/5"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {open && (
        <div className="mt-6">
          <label htmlFor="take" className="sr-only">
            Your take
          </label>
          <div className="rounded-2xl border border-ink/15 bg-paper-deep p-4 focus-within:border-ink">
            <textarea
              id="take"
              data-testid="take-input"
              value={text}
              maxLength={MAX_TEXT}
              rows={2}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Why are you backing or fading this? Keep it to ${MAX_TEXT} characters.`}
              className="w-full resize-none bg-transparent text-[16px] placeholder:text-ink-soft focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-2 font-mono text-[11px] tracking-[0.12em] text-muted uppercase">
                Posting as
                {mySide && mySide.side !== "none" ? (
                  <span className={`rounded-full px-2 py-0.5 font-bold text-ink ${mySide.side === "back" ? "bg-accent" : "bg-fade"}`}>
                    {mySide.side === "back" ? "↑ Backer" : "↓ Fader"} · {mySide.holding.split(" ")[0]}
                  </span>
                ) : (
                  <span className="rounded-full border border-ink/25 px-2 py-0.5">No position</span>
                )}
              </span>
              <span className="num ml-auto font-mono text-[12px] text-muted">
                {text.length} / {MAX_TEXT} · 5 per hour
              </span>
              <button
                type="button"
                data-testid="take-post"
                disabled={busy || !text.trim() || !me}
                onClick={post}
                className="press min-h-11 rounded-full bg-ink px-5 text-[15px] font-semibold text-paper disabled:opacity-40"
              >
                {busy ? "Posting…" : "Post take"}
              </button>
            </div>
          </div>
          <p className="mt-2 text-[13px] text-muted">Your side is read from your position when you post. Takes are stored by Crier, not on-chain.</p>
          {error && (
            <p role="alert" className="mt-2 text-[14px] text-rust" data-testid="take-error">
              {error}
            </p>
          )}
        </div>
      )}

      {reportError && (
        <p role="alert" className="mt-4 text-[14px] text-rust" data-testid="report-error">
          {reportError}
        </p>
      )}
      {takes.length === 0 ? (
        <p className="mt-8 text-[16px] text-ink-soft">{open ? "No takes yet. Say why you backed or faded." : "No takes on this call."}</p>
      ) : (
        <ul className="mt-4 divide-y divide-rule border-b border-rule">
          {takes.slice(0, shown).map((t) => {
            const mine = t.wallet === me;
            const myVote = myVotes[t.id];
            return (
              <li key={t.id} className="py-6" data-testid="take">
                <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
                  <Avatar address={t.wallet} caller={t.caller} />
                  <span className="text-[16px] font-semibold">{t.wallet === HOUSE_CALLER ? "Crier house" : shortAddr(t.wallet)}</span>
                  {mine && <span className="rounded-full bg-ink px-1.5 font-mono text-[11px] text-paper">you</span>}
                  {t.caller && <span className="rounded border-2 border-ink px-1.5 font-mono text-[10px] font-bold tracking-[0.12em] uppercase">Caller</span>}
                  {t.side === "none" ? (
                    <span className="rounded-full border border-ink/20 px-2 py-0.5 font-mono text-[11px] text-muted">No position</span>
                  ) : (
                    <SidePill side={t.side} />
                  )}
                  <span className="num font-mono text-muted" suppressHydrationWarning>
                    {tapeAge(t.ts, now)}
                    {t.holding && <> · holds {t.holding}</>}
                  </span>
                  {t.id === mostAgreed && (
                    <span className="ml-auto inline-flex items-center gap-1 font-mono text-[11px] font-bold tracking-[0.12em] text-accent uppercase">
                      <Icon name="trophy" className="h-3.5 w-3.5" /> Most agreed
                    </span>
                  )}
                </div>
                <p className="mt-3 text-[17px] leading-snug whitespace-pre-line">{t.text}</p>
                <div className="mt-3 flex flex-wrap items-center gap-5">
                  <button type="button" disabled={!me || mine} onClick={() => vote(t.id, "agree")} aria-pressed={myVote === "agree"} className={`${act} ${myVote === "agree" ? "text-ink" : ""}`}>
                    <Icon name="thumbUp" className="h-4 w-4" /> Agree {t.agree}
                  </button>
                  <button type="button" disabled={!me || mine} onClick={() => vote(t.id, "disagree")} aria-pressed={myVote === "disagree"} className={`${act} ${myVote === "disagree" ? "text-ink" : ""}`}>
                    <Icon name="thumbDown" className="h-4 w-4" /> Disagree {t.disagree}
                  </button>
                  {!mine && me && (
                    <button type="button" title="Traders on this call can report; 3 reports hide a take." onClick={() => report(t.id)} disabled={reported.has(t.id)} className={`${act} hover:text-rust`}>
                      <Icon name="flag" className="h-4 w-4" /> {reported.has(t.id) ? "Reported" : "Report"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {takes.length > shown && (
        <button type="button" onClick={() => setShown((s) => s + 20)} className="mt-5 inline-flex min-h-11 items-center gap-2 text-[16px] font-semibold hover:underline">
          Show {takes.length - shown} more takes <Icon name="chevronDown" className="h-4 w-4" />
        </button>
      )}
    </section>
  );
}

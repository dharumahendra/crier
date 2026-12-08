"use client";
import { useCallback, useEffect, useState } from "react";
import type { CallView } from "@crier/core";
import type { Take } from "@/lib/server/social";
import { cleanText, MAX_TEXT } from "@/lib/takes";
import { postSigned, signAction } from "@/lib/signed";
import { useActiveWallet } from "@/wallet/WalletContext";
import { tapeAge } from "@/lib/tape";
import { useNow } from "./hooks";
import { SideChip, WalletTag } from "./Social";
import { CheckCircle } from "./ui";

export interface Social {
  thesis: string | null;
  takes: Take[];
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
export function ThesisQuote({ thesis, callerName }: { thesis: string | null; callerName: string }) {
  if (!thesis) return null;
  return (
    <figure className="mt-6 max-w-3xl border-l-4 border-accent pl-5" data-testid="thesis-quote">
      <blockquote className="hero-serif text-[24px] whitespace-pre-line sm:text-[32px]">“{thesis}”</blockquote>
      <figcaption className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[12px] text-muted">
        — {callerName}
        <span className="inline-flex items-center gap-1 text-ok" title="The SHA-256 of this text equals the thesis hash stored in the call account on Solana.">
          <CheckCircle className="h-4 w-4" /> matches the on-chain hash
        </span>
      </figcaption>
    </figure>
  );
}

type Filter = "all" | "back" | "fade";

export function Takes({ call, social, onPosted }: { call: CallView; social: Social | null; onPosted: () => void }) {
  const wallet = useActiveWallet();
  const now = useNow(15_000);
  const me = wallet.publicKey?.toBase58() ?? null;
  const [filter, setFilter] = useState<Filter>("all");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reported, setReported] = useState<Set<string>>(new Set());
  const takes = (social?.takes ?? []).filter((t) => filter === "all" || t.side === filter);
  const open = call.phase === "live";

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
  const [reportError, setReportError] = useState<string | null>(null);
  const report = async (id: string) => {
    setReportError(null);
    try {
      const signed = await signAction(wallet, "report-take", { call: call.address, id });
      const r = await fetch("/api/takes", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(signed) });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP ${r.status}`);
      setReported((s) => new Set(s).add(id));
      onPosted(); // reload: the take may now be hidden
    } catch (e) {
      setReportError((e as Error).message);
    }
  };

  return (
    <section aria-label="Takes" className="max-w-3xl" data-testid="takes">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="display text-[36px] sm:text-[44px]">
          Takes <span className="num align-top text-[16px] text-muted">{social?.takes.length ?? 0}</span>
        </h2>
        <div role="group" aria-label="Filter takes" className="flex gap-1.5">
          {(["all", "back", "fade"] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`press rounded-full px-3.5 py-1.5 text-[13px] font-medium ${filter === f ? "bg-ink text-paper" : "border border-ink/25 hover:border-ink"}`}
            >
              {f === "all" ? "All" : f === "back" ? "Back side" : "Fade side"}
            </button>
          ))}
        </div>
      </div>

      {open && (
        <div className="mt-5">
          <label htmlFor="take" className="sr-only">
            Your take
          </label>
          <div className="rounded-2xl bg-paper-deep p-3">
            <textarea
              id="take"
              data-testid="take-input"
              value={text}
              maxLength={MAX_TEXT}
              rows={2}
              onChange={(e) => setText(e.target.value)}
              placeholder="Your take…"
              className="w-full resize-none bg-transparent px-1 text-[16px] placeholder:text-muted focus:outline-none"
            />
            <div className="mt-1 flex items-center justify-between gap-3">
              <span className="num text-[12px] text-muted">
                {text.length}/{MAX_TEXT}
              </span>
              <button
                type="button"
                data-testid="take-post"
                disabled={busy || !text.trim() || !me}
                onClick={post}
                className="press rounded-full bg-ink px-5 py-2 text-[14px] font-semibold text-paper disabled:opacity-40"
              >
                {busy ? "Posting…" : "Post"}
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
        <p className="mt-6 text-[16px] text-ink-soft">{open ? "No takes yet. Say why you backed or faded." : "No takes on this call."}</p>
      ) : (
        <ul className="mt-6 divide-y divide-rule">
          {takes.map((t) => (
            <li key={t.id} className="py-4" data-testid="take">
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                {t.side === "none" ? <span className="rounded-full bg-paper-deep px-2.5 py-0.5 font-mono text-[12px] text-muted">No position</span> : <SideChip side={t.side} />}
                <WalletTag address={t.wallet} you={t.wallet === me} />
                {t.caller && <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-[11px] font-bold">caller</span>}
                {t.holding && <span className="num text-muted">holds {t.holding}</span>}
                <span className="num ml-auto text-muted" suppressHydrationWarning>
                  {tapeAge(t.ts, now)}
                </span>
              </div>
              <p className="mt-2 text-[16px] leading-snug whitespace-pre-line">{t.text}</p>
              {t.wallet !== me && me && (
                <button type="button" title="Traders on this call can report; 3 reports hide a take." onClick={() => report(t.id)} disabled={reported.has(t.id)} className="mt-1 text-[12px] text-muted hover:text-rust disabled:opacity-60">
                  {reported.has(t.id) ? "Reported" : "Report"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PublicKey } from "@solana/web3.js";
import {
  FEEDS,
  buildCreateCallIxs,
  callPda,
  hashThesis,
  headline,
  initialPriceBps,
  pickMarketId,
  validateCallInput,
  type AssetSymbol,
  type CallInputError,
  type Direction,
} from "@crier/core";
import { getClients } from "@/lib/clients";
import { confirmSignature } from "@/lib/confirm";
import { friendlyError } from "@/lib/txError";
import { cleanText, MAX_TEXT } from "@/lib/takes";
import { LADDER_MAX, LADDER_MIN, ladderTargets, rungsInBand } from "@/lib/ladder";
import { postSigned, signAction } from "@/lib/signed";
import { useActiveWallet } from "@/wallet/WalletContext";
import { SignerNote } from "@/wallet/SignerNote";
import { pendingButtonLabel } from "@/wallet/state";
import { useLivePrice, useNow } from "@/components/hooks";
import { etDeadline, pct, shortAddr, usd } from "@/components/format";
import { presetEnd, toLocalInput, type ExpiryPreset } from "@/components/expiry";
import { ArrowRight, Asterisk, Icon, Star } from "@/components/ui";

const PRESETS: { id: ExpiryPreset; label: string; long: string }[] = [
  { id: "1h", label: "1h", long: "In 1 hour" },
  { id: "4h", label: "4h", long: "In 4 hours" },
  { id: "close", label: "Tmrw 16:00 ET", long: "Next 16:00 New York" },
  { id: "custom", label: "Custom ≥15m", long: "Pick a date and time" },
];
const LIQ = [50, 100, 250];

/** Store the thesis text; the server checks it against the on-chain hash. A few retries while the call indexes. */
async function postThesis(call: string, text: string) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch("/api/thesis", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ call, text }) }).catch(() => null);
    if (r?.ok || r?.status === 409 || r?.status === 400) return;
    await new Promise((res) => setTimeout(res, 1500));
  }
}
const BAND = 0.5; // create_call accepts targets within ±50% of spot

type Pop = "asset" | "direction" | "target" | "expiry" | "liquidity" | null;

const roundTarget = (t: number) => (t >= 1000 ? Math.round(t / 50) * 50 : Number(t.toFixed(2)));
const fmtTarget = (t: number) => (t >= 1000 ? String(Math.round(t)) : t.toFixed(2));

/** Orange word in the sentence; opens its popover. */
function Token({
  label,
  open,
  onToggle,
  error,
  children,
  name,
}: {
  label: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  error?: boolean;
  children: React.ReactNode;
  name: string;
}) {
  return (
    <span className="relative inline-block">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Change ${name}`}
        onClick={onToggle}
        className={`${tokenClass(error)} ${open ? "bg-accent/15" : ""}`}
      >
        <span key={String(label)} className="flash">
          {label}
        </span>

      </button>
      {open && children}
    </span>
  );
}

/** Same underline for every editable word in the sentence. */
const tokenClass = (error?: boolean) =>
  `whitespace-nowrap rounded-t-md border-b-[0.07em] text-accent transition-colors hover:bg-accent/10 ${
    error ? "border-dashed border-fade" : "border-accent"
  }`;

/**
 * An input that reads as part of the sentence. The visible text is a normal span, so it
 * sits on the same baseline as the words around it; the input on top is transparent and
 * only supplies the caret and editing.
 */
function InlineInput(props: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value"> & { value: string; placeholder?: string }) {
  const { value, placeholder = "0", className = "", ...rest } = props;
  return (
    <span className="relative inline-block">
      <span aria-hidden className={`pr-[0.06em] whitespace-pre ${value ? "" : "opacity-40"}`}>
        {value || placeholder}
      </span>
      <input
        {...rest}
        value={value}
        size={1}
        className={`absolute inset-0 h-full w-full min-w-0 bg-transparent p-0 text-transparent caret-accent selection:bg-accent/30 focus:outline-none ${className}`}
      />
    </span>
  );
}

function Popover({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const out = (e: MouseEvent) => {
      if (ref.current && !ref.current.parentElement?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("keydown", esc);
    document.addEventListener("mousedown", out);
    return () => {
      window.removeEventListener("keydown", esc);
      document.removeEventListener("mousedown", out);
    };
  }, [onClose]);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={title}
      className="drop-in absolute top-full left-0 z-20 mt-2 w-[min(320px,80vw)] rounded-2xl bg-paper p-4 font-sans text-[15px] leading-normal tracking-normal text-ink shadow-[0_24px_60px_-20px_rgb(0_0_0/0.6)]"
    >
      <p className="kicker mb-3 tracking-[0.12em] uppercase">{title}</p>
      {children}
    </div>
  );
}

export function NewCallForm() {
  const router = useRouter();
  const wallet = useActiveWallet();
  const now = useNow();
  const [asset, setAsset] = useState<AssetSymbol>("SOL");
  const [direction, setDirection] = useState<Direction>("above");
  const [target, setTarget] = useState("");
  const [preset, setPreset] = useState<ExpiryPreset>("4h");
  const [custom, setCustom] = useState("");
  const [liquidity, setLiquidity] = useState("100");
  const [thesis, setThesis] = useState("");
  const [ladder, setLadder] = useState(false);
  const [ladderSize, setLadderSize] = useState(3);
  const [ladderStep, setLadderStep] = useState(2);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pop, setPop] = useState<Pop>(null);
  const prices = { SOL: useLivePrice("SOL").live, BTC: useLivePrice("BTC").live };
  const live = prices[asset];
  const toggle = (p: Pop) => setPop((cur) => (cur === p ? null : p));
  // Custom starts one hour out, so the picker shows a value that is also the one in use.
  const choosePreset = (p: ExpiryPreset) => {
    if (p === "custom" && !custom) setCustom(toLocalInput(Math.floor(Date.now() / 1000) + 3600));
    setPreset(p);
  };

  // Suggest a target 2% away from spot when the asset changes.
  useEffect(() => setTarget(""), [asset]);
  useEffect(() => {
    if (live && target === "") setTarget(fmtTarget(roundTarget(live.price * (direction === "above" ? 1.02 : 0.98))));
  }, [live, target, direction]);

  const endTs = useMemo(() => {
    if (preset !== "custom") return presetEnd(preset, now);
    const t = custom ? Math.floor(new Date(custom).getTime() / 1000) : NaN;
    return Number.isFinite(t) ? t : 0;
  }, [preset, custom, now]);

  const targetNum = Number(target);
  const liquidityNum = Number(liquidity);
  const input = live
    ? { asset, direction, target: targetNum, endTs, liquidityUsdc: liquidityNum, spot: live.price, pricePublishTime: live.publishTime, now }
    : null;
  const check = input ? validateCallInput(input) : null;
  const errors = check && !check.ok ? check.errors : [];
  const errorFor = (f: CallInputError["field"]) => errors.find((e) => e.field === f)?.message;
  const oddsBps = input && targetNum > 0 && endTs > now ? initialPriceBps({ ...input, sigmaBps: FEEDS[asset].sigmaBps }) : null;
  const odds = oddsBps !== null ? Math.min(0.97, Math.max(0.03, oddsBps / 10_000)) : null;
  const rungs = useMemo(
    () => (ladder && targetNum > 0 ? ladderTargets(targetNum, direction, ladderSize, ladderStep) : [targetNum]),
    [ladder, targetNum, direction, ladderSize, ladderStep],
  );
  const ladderOk = !ladder || (!!live && rungs.length >= LADDER_MIN && rungsInBand(rungs, live.price) && (direction === "above" ? rungs[0] > live.price : rungs[0] < live.price));
  const totalDeposit = liquidityNum * rungs.length;
  const notEnough = wallet.status === "ready" && wallet.balances ? totalDeposit > wallet.balances.usdc : false;
  const canSubmit = !!check?.ok && ladderOk && wallet.status === "ready" && !busy && !notEnough;
  const toGo = live && targetNum > 0 ? ((targetNum - live.price) / live.price) * 100 : null;
  const bandMax = live ? live.price * (1 + BAND) * 0.999 : null;
  const bandMin = live ? live.price * (1 - BAND) * 1.001 : null;
  const expiryWord = preset === "1h" ? "in 1 hour" : preset === "4h" ? "in 4 hours" : endTs > 0 ? etDeadline(endTs) : "pick a time";

  const firstSig = useRef<string | null>(null);
  /** One create_call through the relayer; returns the call address once confirmed. */
  const createOne = async (relayer: string, t: number, label: string, thesisHash?: Uint8Array): Promise<string> => {
    if (!input || !wallet.publicKey) throw new Error("Wallet is still loading.");
    const clients = getClients();
    const marketId = await pickMarketId(clients);
    const built = await buildCreateCallIxs(clients, {
      ...input,
      target: t,
      now: Math.floor(Date.now() / 1000),
      caller: wallet.publicKey,
      payer: new PublicKey(relayer),
      marketId,
      thesisHash,
    });
    setBusy(`Sign in your wallet…${label}`);
    const tx = await wallet.signForRelay(built.instructions, new PublicKey(relayer));
    setBusy(`Opening the market on Solana…${label}`);
    const sent = await fetch("/api/relay", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tx }),
    });
    const res = await sent.json();
    if (!sent.ok) throw new Error(res.detail ? `${res.error} (${res.detail})` : res.error);
    // The relayer signed with a fresh blockhash: valid for ~150 blocks from now.
    const height = await wallet.connection.getBlockHeight("confirmed");
    const conf = await confirmSignature(wallet.connection, res.signature, height + 150);
    if (conf.err) throw new Error("Call not created. The transaction failed on-chain.");
    firstSig.current ??= res.signature as string;
    return callPda(built.market).toBase58();
  };

  const submit = async () => {
    if (!input || !wallet.publicKey) return;
    firstSig.current = null;
    setBusy("Preparing your call…");
    setError(null);
    const made: string[] = [];
    try {
      const r = await fetch("/api/relay");
      const { relayer, error: relayErr } = await r.json();
      if (!relayer) throw new Error(relayErr ?? "Call creation is unavailable right now.");
      const why = thesis.trim() ? cleanText(thesis) : null;
      if (why && !why.ok) throw new Error(why.error);
      const hash = why?.ok ? await hashThesis(why.text) : undefined;
      const targets = ladder ? rungs : [targetNum];
      for (const [i, t] of targets.entries()) {
        made.push(await createOne(relayer, t, targets.length > 1 ? ` (${i + 1} of ${targets.length})` : "", hash));
        if (why?.ok) void postThesis(made[i], why.text);
      }
      await wallet.refresh();
      if (made.length > 1) {
        setBusy("Linking the ladder…");
        await postSigned("/api/ladder", await signAction(wallet, "ladder", { calls: made })).catch(() => {});
      }
      router.push(`/c/${made[0]}?new=1${firstSig.current ? `&tx=${firstSig.current}` : ""}`);
    } catch (e) {
      // Rungs already made stay on-chain: link them and open the first instead of hiding them.
      if (made.length > 1) await postSigned("/api/ladder", await signAction(wallet, "ladder", { calls: made })).catch(() => {});
      if (made.length > 0) return router.push(`/c/${made[0]}?new=1`);
      setError(friendlyError(e));
      setBusy(null);
    }
  };

  const chip = "press rounded-full border border-ink/20 px-3 py-1.5 text-[13px] font-medium hover:border-ink";
  const targetErr = errorFor("target");
  const why = thesis.trim() ? cleanText(thesis) : null;
  const thesisHash = useThesisHash(why?.ok ? why.text : "");
  const payoutFor = (t: number) => {
    if (!input) return null;
    const bps = initialPriceBps({ ...input, target: t, sigmaBps: FEEDS[asset].sigmaBps });
    const p = Math.min(0.97, Math.max(0.03, bps / 10_000));
    return 1 / p;
  };
  const seg = (on: boolean, dark = false) =>
    `press min-h-11 flex-1 text-[16px] font-bold ${on ? (dark ? "bg-ink text-accent" : "bg-accent text-ink") : dark ? "text-ink hover:bg-ink/10" : "text-paper hover:bg-white/10"}`;

  return (
    <form
      className="grid gap-10 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] lg:gap-16"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="min-w-0">
        <p className="kicker">Step 1 of 3 — Write the call</p>
        <h1 className="display mt-3 text-[64px] md:text-[112px]">
          <span className="md:hidden">Make a call</span>
          <span className="hidden md:inline">Say it.</span>
        </h1>

        <section className="mt-6 rounded-[32px] bg-ink p-6 text-paper sm:p-9" aria-label="Your call">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] tracking-[0.12em] uppercase">
            <p className="flex items-center gap-2 font-bold text-accent">
              <Asterisk className="h-4 w-4" /> Your call
            </p>
            <p className="text-paper/60">Tap any orange word to change it</p>
          </div>

          <div className="mt-7 grid gap-8 md:grid-cols-[minmax(0,1fr)_220px]">
            <div className="display text-[32px] sm:text-[44px]" style={{ lineHeight: 1.45 }}>
          I call{" "}
          <Token name="asset" label={asset} open={pop === "asset"} onToggle={() => toggle("asset")}>
            <Popover title="Pick an asset" onClose={() => setPop(null)}>
              <div className="grid grid-cols-2 gap-2">
                {(["SOL", "BTC"] as AssetSymbol[]).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => {
                      setAsset(a);
                      setPop(null);
                    }}
                    className={`press rounded-xl border p-3 text-left ${asset === a ? "border-ink bg-paper-deep" : "border-ink/15 hover:border-ink/50"}`}
                  >
                    <span className="block text-[18px] font-bold">{a}</span>
                    <span className="num text-[13px] text-ink-soft">{prices[a] ? usd(prices[a]!.price) : "…"}</span>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-[13px] text-ink-soft">Changing the asset resets the target to spot ±2%.</p>
            </Popover>
          </Token>{" "}
          <br />
          going{" "}
          <Token name="direction" label={direction} open={pop === "direction"} onToggle={() => toggle("direction")}>
            <Popover title="Direction" onClose={() => setPop(null)}>
              {(["above", "below"] as Direction[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setDirection(d);
                    setPop(null);
                  }}
                  className={`press mb-2 block w-full rounded-xl border p-3 text-left ${direction === d ? "border-ink bg-paper-deep" : "border-ink/15 hover:border-ink/50"}`}
                >
                  <span className="block font-bold capitalize">{d}</span>
                  <span className="text-[13px] text-ink-soft">
                    YES if the price is {d === "above" ? "above" : "below"} the target at expiry.
                  </span>
                </button>
              ))}
              <p className="text-[13px] text-ink-soft">A tie counts as NO.</p>
            </Popover>
          </Token>{" "}
          <span className="relative inline-block">
            <span className={`${tokenClass(!!targetErr)} cursor-text`}>
              $
              <InlineInput
                aria-label="Target price in USD"
                data-testid="target"
                inputMode="decimal"
                value={target}
                onFocus={() => setPop("target")}
                onChange={(e) => setTarget(e.target.value.replace(/[^0-9.]/g, ""))}
              />
            </span>
            {pop === "target" && (
              <Popover title="Type a price" onClose={() => setPop(null)}>
                <p className="num text-[13px] text-ink-soft">
                  {toGo !== null ? `${toGo >= 0 ? "+" : ""}${toGo.toFixed(1)}% vs spot` : "Reading spot…"}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {[-2, -1, 0, 1, 2, 5].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => live && setTarget(fmtTarget(roundTarget(live.price * (1 + p / 100))))}
                      className={chip}
                    >
                      {p === 0 ? "Spot" : `${p > 0 ? "+" : ""}${p}%`}
                    </button>
                  ))}
                </div>
                {bandMin !== null && bandMax !== null && (
                  <p className="num mt-3 flex justify-between text-[12px] text-ink-soft">
                    <span>Min {usd(bandMin)}</span>
                    <span>Max {usd(bandMax)}</span>
                  </p>
                )}
              </Popover>
            )}
          </span>{" "}
          <br />
          by{" "}
          <Token name="expiry" label={expiryWord} open={pop === "expiry"} onToggle={() => toggle("expiry")} error={!!errorFor("endTs")}>
            <Popover title="Expiry" onClose={() => setPop(null)}>
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    choosePreset(p.id);
                    if (p.id !== "custom") setPop(null);
                  }}
                  className={`press mb-1.5 block w-full rounded-xl border px-3 py-2 text-left ${preset === p.id ? "border-ink bg-paper-deep" : "border-ink/15 hover:border-ink/50"}`}
                >
                  {p.long}
                </button>
              ))}
              <p className="text-[13px] text-ink-soft">At least 16 minutes, at most 30 days.</p>
            </Popover>
          </Token>{" "}
          <br />
          and back it with
          <br />
          <span className="relative inline-block">
            <span className={`${tokenClass(!!errorFor("liquidityUsdc") || notEnough)} cursor-text`}>
              <InlineInput
                aria-label="Starting liquidity in mUSDC"
                data-testid="liquidity"
                inputMode="decimal"
                value={liquidity}
                onFocus={() => setPop("liquidity")}
                onChange={(e) => setLiquidity(e.target.value.replace(/[^0-9.]/g, ""))}
              />{" "}
              mUSDC
            </span>
            {pop === "liquidity" && (
              <Popover title="Seed the market" onClose={() => setPop(null)}>
                <p className="num text-[13px] text-ink-soft">
                  Wallet: {wallet.balances ? `${wallet.balances.usdc.toLocaleString("en-US", { maximumFractionDigits: 2 })} mUSDC` : "…"}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {LIQ.map((v) => (
                    <button key={v} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setLiquidity(String(v))} className={chip}>
                      {v}
                    </button>
                  ))}
                  {wallet.balances && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setLiquidity(String(Math.floor(wallet.balances!.usdc)))}
                      className={chip}
                    >
                      Max
                    </button>
                  )}
                </div>
                <p className="mt-3 text-[13px] leading-snug text-ink-soft">
                  Minimum 50. It seeds the market so people can trade right away; you get it back, plus or minus the market&apos;s
                  moves, after settlement.
                </p>
              </Popover>
            )}
            <span className="text-paper">.</span>
          </span>
            </div>

            <Gauge
              asset={asset}
              spot={live?.price ?? null}
              target={targetNum > 0 ? targetNum : null}
              toGo={toGo}
              odds={odds}
            />
          </div>

          {(targetErr || errorFor("endTs") || errorFor("liquidityUsdc") || errorFor("price") || notEnough) && (
            <div role="alert" className="mt-6 rounded-2xl border border-dashed border-fade p-4 text-[15px] text-fade">
              {[targetErr, errorFor("endTs"), errorFor("liquidityUsdc"), errorFor("price"), notEnough ? "Your wallet has less mUSDC than this." : null]
                .filter(Boolean)
                .map((m) => (
                  <p key={m!}>{m}</p>
                ))}
              {targetErr && live && bandMax !== null && bandMin !== null && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {targetNum > 0 && (
                    <button
                      type="button"
                      onClick={() => setTarget(fmtTarget(targetNum > live.price ? bandMax : bandMin))}
                      className="press rounded-full bg-fade px-4 py-1.5 text-[13px] font-semibold text-ink"
                    >
                      Use {usd(targetNum > live.price ? bandMax : bandMin)}
                    </button>
                  )}
                  <button type="button" onClick={() => setTarget("")} className="press rounded-full border border-fade px-4 py-1.5 text-[13px] font-semibold">
                    Reset to spot {direction === "above" ? "+" : "−"}2%
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="mt-8 rounded-[20px] bg-char p-4">
            <p className="font-mono text-[11px] tracking-[0.12em] text-paper/60 uppercase">Change expiry</p>
            <div role="radiogroup" aria-label="Expiry" className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={preset === p.id}
                  onClick={() => choosePreset(p.id)}
                  className={`press min-h-11 rounded-lg font-mono text-[13px] font-bold ${preset === p.id ? "bg-accent text-ink" : "bg-white/10 text-paper hover:bg-white/15"}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {preset === "custom" && (
              <input
                type="datetime-local"
                aria-label="Custom expiry"
                data-testid="custom-expiry"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                className="num mt-3 rounded-xl border border-white/20 bg-transparent px-4 py-2 text-paper [color-scheme:dark]"
              />
            )}
            {endTs > 0 && (
              <p className="num mt-3 text-[13px] text-paper/60" suppressHydrationWarning>
                Settles {etDeadline(endTs)} · {new Date(endTs * 1000).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" })}
              </p>
            )}
          </div>

          <a href="#thesis" className="mt-8 flex items-center gap-3 border-t border-white/10 pt-6 text-[16px] text-paper/70 hover:text-paper">
            <Icon name="chat" className="h-5 w-5 shrink-0 text-accent" />
            <span className="truncate">{why?.ok ? `Why? ${why.text}` : "Why? Add a thesis below (optional)."}</span>
          </a>
        </section>

        {/* Step 2: the thesis */}
        <section className="mt-16" aria-labelledby="step-why">
          <StepHead n="02" kicker="Step 2 of 3 — Why? (optional, shown on the call page)" title="Back it up." id="step-why" />
          <div className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 md:gap-x-8">
            <span aria-hidden className="hero-serif -mt-2 hidden text-[96px] leading-none text-accent md:block">
              “
            </span>
            <div className="col-span-2 rounded-[18px] border-2 border-ink px-4 py-3 md:col-span-1 md:rounded-none md:border-0 md:border-l-2 md:border-accent md:py-1 md:pl-7">
              <label htmlFor="thesis" className="sr-only">
                Why? (optional)
              </label>
              <textarea
                id="thesis"
                data-testid="thesis"
                value={thesis}
                maxLength={MAX_TEXT}
                rows={3}
                onChange={(e) => setThesis(e.target.value)}
                placeholder="ETF outflows and a token unlock on Thursday…"
                style={{ lineHeight: 1.3 }}
                className="hero-serif w-full resize-none bg-transparent text-[20px] !font-normal text-ink placeholder:text-ink/30 focus:outline-none md:text-[34px]"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]">
                  <span className="font-mono text-[11px] tracking-[0.12em] text-muted uppercase">Try:</span>
                  {TRY.map(([label, start], i) => (
                    <span key={label} className="flex items-center gap-3">
                      {i > 0 && <span className="text-muted">/</span>}
                      <button
                        type="button"
                        onClick={() => setThesis((t) => (t.trim() ? t : start))}
                        className="font-semibold hover:text-accent-deep"
                      >
                        {label}
                      </button>
                    </span>
                  ))}
                </p>
                <Ring used={thesis.length} max={MAX_TEXT} />
              </div>
              {why && !why.ok && <p className="mt-2 text-[14px] text-rust">{why.error}</p>}
            </div>
          </div>
          <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-ink px-5 py-3.5 text-paper" data-testid="thesis-hash">
            <span className="font-mono text-[16px] font-bold text-accent">#</span>
            <span className="font-mono text-[11px] tracking-[0.12em] text-paper/50 uppercase">SHA-256</span>
            <span className="num text-[14px]">{thesisHash ? groupHash(thesisHash) : "nothing to hash yet"}</span>
            <span className="ml-auto text-[14px] text-paper/60">Stored on-chain at publish. Can’t be edited.</span>
          </p>
        </section>

        {/* Step 3: the ladder */}
        <section className="mt-16" aria-labelledby="step-ladder" data-testid="ladder">
          <StepHead n="03" accent kicker={`Step 3 of 3 — Optional · ${LADDER_MIN}–${LADDER_MAX} linked calls, one signature`} title="Climb the ladder." id="step-ladder" />
          <div className="mt-6 rounded-[28px] bg-accent p-6 text-ink sm:p-8">
            <div className="flex items-start justify-between gap-6">
              <p className="max-w-xl text-[17px] font-semibold">Same direction, stepped targets. Each rung is its own market — further rungs pay more.</p>
              <button
                type="button"
                role="switch"
                aria-checked={ladder}
                aria-label="Make it a ladder"
                data-testid="ladder-toggle"
                onClick={() => setLadder((v) => !v)}
                className={`relative h-9 w-[60px] shrink-0 rounded-full border-2 border-ink transition-colors ${ladder ? "bg-ink" : "bg-transparent"}`}
              >
                <span className={`absolute top-1/2 h-6 w-6 -translate-y-1/2 rounded-full transition-all ${ladder ? "left-[28px] bg-accent" : "left-1 bg-ink"}`} />
              </button>
            </div>
            {ladder && (
              <div className="step-in">
                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                  <div>
                    <p className="font-mono text-[11px] font-bold tracking-[0.12em] uppercase">Rungs</p>
                    <div className="mt-2 flex overflow-hidden rounded-xl border-2 border-ink">
                      {Array.from({ length: LADDER_MAX - LADDER_MIN + 1 }, (_, i) => i + LADDER_MIN).map((n) => (
                        <button key={n} type="button" aria-pressed={ladderSize === n} onClick={() => setLadderSize(n)} className={seg(ladderSize === n, true)}>
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="font-mono text-[11px] font-bold tracking-[0.12em] uppercase">Step between rungs</p>
                    <div className="mt-2 flex overflow-hidden rounded-xl border-2 border-ink">
                      {[1, 2, 5].map((s) => (
                        <button key={s} type="button" aria-pressed={ladderStep === s} onClick={() => setLadderStep(s)} className={seg(ladderStep === s, true)}>
                          {s}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="mt-6 rounded-[20px] bg-ink p-5 text-paper sm:p-6">
                  <ol className="flex h-[230px] items-end gap-3" data-testid="ladder-rungs">
                    {rungs.map((t, i) => {
                      const pays = payoutFor(t);
                      return (
                        <li
                          key={t}
                          className={`grow-up flex min-w-0 flex-1 flex-col rounded-t-xl p-3 sm:p-4 ${i === 0 ? "bg-accent text-ink" : "bg-char"}`}
                          style={{ height: `${55 + (i / Math.max(1, rungs.length - 1)) * 45}%`, ["--i" as string]: i }}
                        >
                          <span className="font-mono text-[10px] font-bold tracking-[0.12em] uppercase opacity-70">{i === 0 ? "Your call" : `Rung ${i + 1}`}</span>
                          <span className="display mt-1 truncate text-[20px] sm:text-[26px]">{usd(t)}</span>
                          {pays !== null && <span className={`mt-1 font-mono text-[12px] ${i === 0 ? "" : "text-fade"}`}>Back pays {pays.toFixed(1)}×</span>}
                        </li>
                      );
                    })}
                  </ol>
                  <p className="num border-t border-dashed border-white/30 pt-2 text-right text-[12px] text-paper/55">NOW {live ? usd(live.price) : "…"}</p>
                </div>
                {!ladderOk && <p className="mt-4 text-[14px] font-semibold">Every rung must be on the {direction === "above" ? "upside" : "downside"} of spot and within ±50%.</p>}
                <p className="mt-5 font-mono text-[11px] font-bold tracking-[0.12em] uppercase">
                  Each rung needs ≥50 mUSDC liquidity · total deposit {totalDeposit.toLocaleString("en-US")} mUSDC
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-28 lg:self-start">
        <p className="kicker">Live preview — share card (updates as you type)</p>
        <div className="rounded-[24px] bg-ink p-7 text-paper" data-testid="preview">
          <p className="font-mono text-[12px] text-paper/60">crier · {wallet.publicKey ? shortAddr(wallet.publicKey.toBase58()) : "you"}</p>
          <p className="display mt-8 text-[34px] leading-[1.05]">
            {targetNum > 0 ? headline(asset, direction, targetNum) : `${asset} ${direction} …`}
            {endTs > now && <span suppressHydrationWarning> by {etDeadline(endTs)}</span>}
          </p>
          <p className="mt-8 flex items-center justify-between gap-3 font-mono text-[13px]">
            <span className="text-accent">Opening odds {odds !== null ? `${pct(odds)} YES` : "—"}</span>
            <span className="text-paper/80">Back it or fade it →</span>
          </p>
        </div>

        <dl className="rounded-[20px] border border-ink/15 px-5 py-3 text-[15px]">
          {[
            ["Fair opening price (Φ, σ 30d)", oddsBps !== null ? `${oddsBps.toLocaleString("en-US")} bps` : "—"],
            ["You deposit", `${totalDeposit > 0 ? totalDeposit.toLocaleString("en-US") : 0} mUSDC${rungs.length > 1 ? ` (${rungs.length} × ${liquidityNum || 0})` : ""}`],
            ["Network fees & rent", "Paid by Crier relayer"],
            ["Your fee on every trade", "1% → 80% to you"],
            ["Thesis", why?.ok ? `hashed · ${why.text.length} chars` : "none"],
            ["Ladder", ladder ? `${rungs.length} rungs · step ${ladderStep}%` : "off"],
          ].map(([k, v], i) => (
            <div key={k} className={`flex items-baseline justify-between gap-4 py-2 ${i === 4 ? "mt-2 border-t border-ink/10 pt-3" : ""} ${i === 5 ? "border-t border-ink/10" : ""}`}>
              <dt className="text-ink-soft">{k}</dt>
              <dd className="num text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>

        {error && (
          <p role="alert" className="shake rounded-2xl bg-paper-deep px-4 py-3 text-[14px] text-rust" data-testid="create-error">
            {error}
          </p>
        )}

        <button
          type="submit"
          data-testid="create-submit"
          disabled={!canSubmit}
          className="press flex w-full items-center justify-center gap-2 rounded-full bg-accent px-5 py-5 text-[18px] font-semibold text-ink hover:bg-accent-deep disabled:opacity-40"
        >
          {busy ??
            pendingButtonLabel(wallet.signer) ??
            (wallet.status === "error" ? (
              "Wallet unavailable"
            ) : wallet.status !== "ready" ? (
              "Setting up your wallet…"
            ) : notEnough ? (
              `Needs ${totalDeposit.toLocaleString("en-US")} mUSDC`
            ) : (
              <>
                {rungs.length > 1 ? `Sign & publish ${rungs.length} calls` : "Sign & publish call"} <ArrowRight className="h-5 w-5" />
              </>
            ))}
        </button>
        {(notEnough || wallet.status === "error") && (
          <div className="grid gap-2" data-testid="create-funds">
            {wallet.error && <p className="text-center text-[13px] text-rust">{wallet.error}</p>}
            <button
              type="button"
              data-testid="create-topup"
              onClick={() => void wallet.topUp()}
              className="press w-full rounded-full border border-ink/30 px-5 py-3 text-[15px] font-semibold hover:bg-ink/5"
            >
              Get devnet test funds
            </button>
          </div>
        )}
        <SignerNote />
        <p className="text-center text-[13px] text-muted">You sign once. Limit: 5 calls/hour per wallet, 10 open at a time.</p>
      </aside>
    </form>
  );
}

const TRY: [string, string][] = [
  ["a catalyst", "Catalyst: "],
  ["a level", "Level: "],
  ["a flow", "Flow: "],
];

/** SHA-256 of the cleaned thesis, recomputed 300 ms after typing stops. */
function useThesisHash(text: string) {
  const [hex, setHex] = useState<string | null>(null);
  useEffect(() => {
    if (!text) return setHex(null);
    let live = true;
    const t = setTimeout(() => {
      void hashThesis(text).then((h) => live && setHex(Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("")));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [text]);
  return hex;
}

const groupHash = (hex: string) => `${hex.slice(0, 4)} ${hex.slice(4, 8)} ${hex.slice(8, 12)} … ${hex.slice(-8, -4)} ${hex.slice(-4)}`;

function StepHead({ n, kicker, title, id, accent = false }: { n: string; kicker: string; title: string; id: string; accent?: boolean }) {
  return (
    <div className="flex items-center gap-4 md:gap-5">
      <span className={`relative grid h-16 w-16 shrink-0 place-items-center md:h-20 md:w-20 ${accent ? "text-accent" : "text-ink"}`}>
        <Star spikes={14} className="absolute inset-0 h-full w-full" />
        <span className={`display relative text-[22px] md:text-[26px] ${accent ? "text-ink" : "text-accent"}`}>{n}</span>
      </span>
      <div className="min-w-0">
        <p className="font-mono text-[11px] tracking-[0.12em] text-muted uppercase">{kicker}</p>
        <h2 id={id} className="display mt-1 text-[40px] md:text-[64px]">
          {title}
        </h2>
      </div>
    </div>
  );
}

/** Characters used, as a ring. */
function Ring({ used, max }: { used: number; max: number }) {
  const r = 11;
  const c = 2 * Math.PI * r;
  return (
    <span className="flex items-center gap-2 font-mono text-[13px] font-bold">
      <svg viewBox="0 0 28 28" className="h-7 w-7 -rotate-90" aria-hidden>
        <circle cx="14" cy="14" r={r} fill="none" stroke="currentColor" strokeOpacity={0.15} strokeWidth={3} />
        <circle cx="14" cy="14" r={r} fill="none" stroke="currentColor" strokeWidth={3} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, used / max))} />
      </svg>
      {used} / {max}
    </span>
  );
}

/** Live Pyth spot against the target, on one vertical rule, plus the fair opening odds. */
function Gauge({ asset, spot, target, toGo, odds }: { asset: string; spot: number | null; target: number | null; toGo: number | null; odds: number | null }) {
  const targetTop = target === null || spot === null || target >= spot;
  const mark = (label: string, value: string, tone: string, testid?: string) => (
    <span className="block">
      <span className={`num block text-[15px] font-bold ${tone}`} data-testid={testid}>
        {value}
      </span>
      <span className="font-mono text-[10px] tracking-[0.12em] text-paper/50 uppercase">{label}</span>
    </span>
  );
  const t = mark("Target", target !== null ? usd(target) : "—", "text-accent");
  const s = mark("Spot now", spot !== null ? usd(spot) : "Reading the Pyth price…", "text-paper", "spot");
  return (
    <div className="rounded-[20px] bg-char p-5">
      <p className="flex items-center gap-2 font-mono text-[11px] tracking-[0.12em] text-paper/60 uppercase">
        <span className="live-dot" aria-hidden /> Live · Pyth {asset}/USD
      </p>
      <div className="relative mt-5 grid gap-5 pl-7">
        <span aria-hidden className="absolute top-2 bottom-6 left-[7px] w-[2px] bg-accent" />
        <span aria-hidden className={`absolute left-0 h-4 w-4 ${targetTop ? "top-1" : "bottom-5"}`}>
          <span className="block h-[2px] w-4 translate-y-[6px] bg-accent" />
        </span>
        <Star aria-hidden spikes={10} className={`absolute left-0 h-4 w-4 text-paper ${targetTop ? "bottom-5" : "top-1"}`} />
        {targetTop ? t : s}
        <span className="num text-[18px] font-semibold">
          {toGo !== null ? `${toGo >= 0 ? "+" : ""}${toGo.toFixed(1)}% to go` : "…"}
        </span>
        {targetTop ? s : t}
      </div>
      <div className="mt-5 border-t border-white/10 pt-4">
        <p className="font-mono text-[11px] tracking-[0.12em] text-paper/60 uppercase">Opening odds</p>
        <p className="display mt-1 text-[48px] text-accent">{odds !== null ? pct(odds) : "—"}</p>
        <p className="font-mono text-[11px] tracking-[0.12em] text-paper/60 uppercase">YES · fair price</p>
      </div>
    </div>
  );
}

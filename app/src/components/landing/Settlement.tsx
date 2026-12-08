"use client";
import type { CallView } from "@crier/core";
import { etDeadline, usd } from "@/components/format";
import { explorerAddress } from "@/lib/env";
import { Kicker, Star } from "@/components/ui";

const et = (ts: number) =>
  new Date(ts * 1000).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

/** "(05) Settlement": how a call settles, shown on the newest call Pyth actually settled. */
export function Settlement({ example }: { example: CallView | null }) {
  const ex = example && example.resolvedPrice !== null && example.asset ? example : null;
  const backWon = ex?.outcome === "yes";
  const steps = [
    { t: ex ? et(ex.endTs) : "Deadline", title: "Expiry", body: "Trading closes. No new Back or Fade." },
    {
      t: ex?.resolvedPublishTime ? et(ex.resolvedPublishTime) : "First publish ≥ deadline",
      title: "First price",
      body: ex
        ? `${usd(ex.resolvedPrice!)}: the first Pyth price at or after the deadline.`
        : "The first Pyth price published at or after the deadline. Exactly one qualifies.",
    },
    {
      t: "prev < deadline ≤ publish",
      title: "Checked on-chain",
      body: "The program verifies the Pyth update: full verification, the call's feed, and its previous publish time before the deadline.",
    },
    {
      t: ex?.resolvedPublishTime ? et(ex.resolvedPublishTime) : "Same transaction",
      title: "Settled",
      body: ex
        ? `${usd(ex.resolvedPrice!)} is ${ex.resolvedPrice! > ex.target ? "above" : ex.resolvedPrice! < ex.target ? "below" : "at"} ${usd(ex.target)} → ${backWon ? "Back" : "Fade"} wins.`
        : "Above or below the target decides it. Ties go to Fade.",
      hot: true,
    },
    { t: "Anytime", title: "Claim", body: "Winners claim. Caller withdraws the fee.", dim: true },
  ];

  return (
    <section id="settlement" className="scroll-mt-24 bg-ink text-paper">
      <div className="wrap pt-24 pb-16 text-center md:pt-32">
        <Kicker n="05" className="text-paper/60">
          Settlement
        </Kicker>
        <h2 className="display tighten mx-auto mt-8 max-w-5xl text-[64px] md:text-[150px] lg:text-[180px]">No opinions at expiry.</h2>
        <p className="mx-auto mt-10 max-w-3xl text-[17px] leading-relaxed text-paper/70 md:text-[20px]">
          A call settles on the first Pyth SOL/USD or BTC/USD price published at or after its deadline. The program checks that price itself: fully
          verified, the right feed, and a previous publish time before the deadline, so exactly one price qualifies. Ties go to Fade. There is no
          admin override.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          {["Pyth Receiver · PriceUpdateV2", "prev_publish_time < end_ts ≤ publish_time", "VerificationLevel::Full"].map((t) => (
            <span key={t} className="flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 font-mono text-[13px]">
              <Star className="h-3 w-3" />
              {t}
            </span>
          ))}
        </div>
      </div>

      <div className="wrap pb-24">
        <p className="font-mono text-[11px] tracking-[0.14em] text-paper/60 uppercase">
          How a call settles{ex && <> · Example: {ex.headline} by {etDeadline(ex.endTs)}</>}
        </p>
        <ol className="mt-6 grid gap-8 md:grid-cols-5 md:gap-0">
          {steps.map((s, i) => (
            <li key={s.title} className="relative md:pr-6">
              <div className="flex items-center">
                <Star spikes={12} className={`relative z-10 h-6 w-6 shrink-0 ${s.hot ? "text-accent" : s.dim ? "text-paper/40" : "text-paper"}`} />
                {i < steps.length - 1 && <span className={`hidden h-[2px] flex-1 md:block ${i < 3 ? "bg-accent" : "bg-white/20"}`} aria-hidden />}
              </div>
              <p className={`mt-4 font-mono text-[11px] tracking-[0.1em] ${s.hot ? "text-accent" : "text-paper/60"}`} suppressHydrationWarning>
                {s.t}
              </p>
              <h3 className={`display mt-2 text-[26px] tracking-[-0.05em] ${s.hot ? "text-accent" : s.dim ? "text-paper/55" : ""}`}>{s.title}</h3>
              <p className="mt-2 max-w-[240px] text-[14px] leading-relaxed text-paper/70">{s.body}</p>
            </li>
          ))}
        </ol>

        <div className="mt-14 grid gap-6 md:grid-cols-2">
          <div className="rounded-[24px] border border-white/15 bg-char p-6 font-mono text-[13px] sm:p-7">
            <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4 text-[11px] tracking-[0.14em] uppercase">
              <span className="flex items-center gap-2 font-bold">
                <Star className="h-3 w-3 text-accent" /> Pyth read · receipt
              </span>
              {ex && (
                <a href={explorerAddress(ex.address)} target="_blank" rel="noreferrer" className="text-accent normal-case hover:underline">
                  View on explorer ↗
                </a>
              )}
            </div>
            <dl>
              {(ex
                ? [
                    ["feed", `${ex.asset}/USD · Pyth Receiver`],
                    ["deadline", `${et(ex.endTs)} ET`],
                    ["publish_time", ex.resolvedPublishTime ? `${new Date(ex.resolvedPublishTime * 1000).toLocaleDateString("en-CA", { timeZone: "America/New_York" })} ${et(ex.resolvedPublishTime)} ET` : "–"],
                    ["price", ex.resolvedPrice!.toLocaleString("en-US", { maximumFractionDigits: 2 })],
                    ["verification", "Full"],
                    ["target", `${ex.direction} ${ex.target.toLocaleString("en-US", { minimumFractionDigits: 2 })}`],
                    ["result", `${backWon ? "Back" : "Fade"} wins ✓`],
                  ]
                : [
                    ["feed", "SOL/USD · Pyth Receiver"],
                    ["deadline", "from the call"],
                    ["publish_time", "first at or after the deadline"],
                    ["price", "checked on-chain"],
                    ["verification", "Full"],
                    ["target", "from the call"],
                    ["result", "Back or Fade wins"],
                  ]
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-white/10 py-3 last:border-b-0">
                  <dt className="text-paper/55">{k}</dt>
                  <dd className={`text-right ${k === "result" ? "font-bold tracking-[0.1em] text-accent uppercase" : ""}`} suppressHydrationWarning>
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="rounded-[24px] bg-fade p-6 text-ink sm:p-7">
            <p className="font-mono text-[11px] font-bold tracking-[0.14em] uppercase">Nobody picks the price</p>
            <h3 className="display mt-4 text-[34px] tracking-[-0.05em] sm:text-[40px]">One price. Checked by the program.</h3>
            <p className="mt-4 text-[15px] leading-relaxed">
              Crier&rsquo;s keeper posts the Pyth update a minute or two after the deadline, but anyone may send it. Pyth keeps that update for good,
              so a slow keeper only delays settlement; it can&rsquo;t change the result. An earlier, later or partly verified price is rejected.
            </p>
            <dl className="mt-6 border-t-2 border-ink text-[15px]">
              {[
                ["Which price", "→ first at or after the deadline"],
                ["Who can settle", "→ anyone"],
                ["Admin override", "→ none"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-ink/15 py-3">
                  <dt className="font-semibold">{k}</dt>
                  <dd className="font-mono text-[12px] tracking-[0.08em]">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}

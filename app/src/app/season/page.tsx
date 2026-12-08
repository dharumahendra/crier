import type { Metadata } from "next";
import Link from "next/link";
import { getSeason } from "@/lib/server/season";
import { HOUSE_CALLER } from "@/lib/env";
import { MIN_TRADES, PODIUM_PRIZES, type CallerRow, type TraderRow } from "@/lib/season";
import { fmtEdge } from "@/components/Score";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Kicker, Star } from "@/components/ui";
import { SeasonClock } from "./SeasonClock";

export const metadata: Metadata = { title: "Season" };
export const dynamic = "force-dynamic";

const short = (a: string) => (a === HOUSE_CALLER ? "Crier house" : `${a.slice(0, 4)}…${a.slice(-4)}`);
const money = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}`;
const day = (ts: number) => new Date(ts * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function Podium<T>({ rows, label, value, href }: { rows: T[]; label: (r: T) => string; value: (r: T) => string; href: (r: T) => string | null }) {
  const order = [1, 0, 2]; // second, first, third
  return (
    <ol className="mt-8 grid grid-cols-3 items-end gap-3" aria-label="Top three">
      {order.map((i) => {
        const r = rows[i];
        const h = ["h-40", "h-28", "h-20"][i];
        const link = r ? href(r) : null;
        return (
          <li key={i} className="flex flex-col items-center text-center">
            {r ? (
              <>
                {link ? (
                  <Link href={link} className="display truncate text-[20px] hover:text-accent sm:text-[26px]">
                    {label(r)}
                  </Link>
                ) : (
                  <span className="display truncate text-[20px] sm:text-[26px]">{label(r)}</span>
                )}
                <span className="num mt-1 text-[15px] font-bold">{value(r)}</span>
              </>
            ) : (
              <span className="text-[14px] text-muted">Open spot</span>
            )}
            <div className={`mt-3 flex w-full flex-col items-center justify-start rounded-t-2xl pt-3 ${h} ${i === 0 ? "bg-accent" : "bg-ink text-paper"}`}>
              <span className="display text-[32px]">{i + 1}</span>
              <span className="num text-[12px] opacity-80">{PODIUM_PRIZES[i]} mUSDC</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function CallerTable({ rows }: { rows: CallerRow[] }) {
  return (
    <table className="mt-8 w-full text-left" data-testid="season-callers">
      <thead className="font-mono text-[12px] text-muted">
        <tr className="border-b border-ink">
          <th className="w-10 py-2 font-normal">#</th>
          <th className="py-2 font-normal">Caller</th>
          <th className="py-2 text-right font-normal">Edge</th>
          <th className="py-2 text-right font-normal">Hit–settled</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.caller} className="border-b border-rule">
            <td className="num py-3 text-muted">{i + 1}</td>
            <td className="py-3">
              <Link href={`/u/${r.caller}`} className="font-semibold hover:text-accent">
                {short(r.caller)}
              </Link>
            </td>
            <td className="num py-3 text-right font-bold">{fmtEdge(r.edgePts)}</td>
            <td className="num py-3 text-right">
              {r.won}–{r.settled}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TraderTable({ rows }: { rows: TraderRow[] }) {
  return (
    <table className="mt-8 w-full text-left" data-testid="season-traders">
      <thead className="font-mono text-[12px] text-muted">
        <tr className="border-b border-ink">
          <th className="w-10 py-2 font-normal">#</th>
          <th className="py-2 font-normal">Trader</th>
          <th className="py-2 text-right font-normal">P&amp;L (mUSDC)</th>
          <th className="py-2 text-right font-normal">Trades</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.wallet} className="border-b border-rule">
            <td className="num py-3 text-muted">{i + 1}</td>
            <td className="num py-3">{short(r.wallet)}</td>
            <td className={`num py-3 text-right font-bold ${r.pnl > 0 ? "text-ok" : r.pnl < 0 ? "text-rust" : ""}`}>{money(r.pnl)}</td>
            <td className="num py-3 text-right">{r.trades}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default async function SeasonPage() {
  const s = await getSeason().catch(() => null);
  if (!s)
    return (
      <div className="wrap py-20">
        <AutoRefresh intervalMs={30_000} />
        <p className="text-rust">Could not read devnet right now. Retrying…</p>
      </div>
    );
  const empty = (what: string) => <p className="mt-8 text-[16px] text-ink-soft">No {what} qualify yet this week.</p>;
  return (
    <div className="wrap pt-8 pb-20 md:pt-12">
      <AutoRefresh intervalMs={60_000} />
      <Kicker n="season">
        Week of {day(s.season.start)} – {day(s.season.end - 1)} (UTC)
      </Kicker>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
        <h1 className="display text-[80px] md:text-[150px]">Season</h1>
        <div className="rounded-[24px] bg-ink px-6 py-4 text-paper">
          <p className="font-mono text-[11px] tracking-[0.12em] text-paper/60 uppercase">Ends in</p>
          <SeasonClock end={s.season.end} />
        </div>
      </div>

      <div className="mt-14 grid gap-16 lg:grid-cols-2">
        <section aria-labelledby="callers-h">
          <h2 id="callers-h" className="display text-[44px]">
            <Star className="mr-2 inline h-7 w-7 text-accent" />
            Callers
          </h2>
          <p className="mt-2 text-[15px] text-ink-soft">Edge over the opening odds, on calls Pyth settled this week. At least 3 settled calls.</p>
          {s.callers.length ? (
            <>
              <Podium rows={s.callers} label={(r) => short(r.caller)} value={(r) => `${fmtEdge(r.edgePts)} pts`} href={(r) => `/u/${r.caller}`} />
              <CallerTable rows={s.callers} />
            </>
          ) : (
            empty("callers")
          )}
        </section>
        <section aria-labelledby="traders-h">
          <h2 id="traders-h" className="display text-[44px]">
            <Star className="mr-2 inline h-7 w-7 text-fade" />
            Traders
          </h2>
          <p className="mt-2 text-[15px] text-ink-soft">
            Realized P&amp;L on calls settled this week: sells and claims minus buys. Wins count once claimed. At least {MIN_TRADES} trades.
          </p>
          {s.partial && <p className="mt-2 font-mono text-[12px] text-muted">Still reading this week&apos;s trades from devnet; standings may move.</p>}
          {s.traders.length ? (
            <>
              <Podium rows={s.traders} label={(r) => short(r.wallet)} value={(r) => `${money(r.pnl)} mUSDC`} href={() => null} />
              <TraderTable rows={s.traders} />
            </>
          ) : (
            empty("traders")
          )}
        </section>
      </div>

      <section className="mt-20 rounded-[28px] bg-paper-deep p-6 sm:p-10" aria-labelledby="rules-h">
        <h2 id="rules-h" className="display text-[36px]">
          Rules
        </h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-5 text-[15px] text-ink-soft">
          <li>A season is one UTC week, Monday 00:00 to Sunday 23:59. Standings refresh every few minutes.</li>
          <li>Every call settled from Pyth counts; the few early admin-settled calls do not, the same as the on-chain record.</li>
          <li>Wallets run by the Crier team are excluded. Prizes are test mUSDC on Solana devnet: they have no real value.</li>
          <li>Prizes are sent by hand after the week ends, after a check for wash trading between linked wallets.</li>
        </ul>
        {s.previous && (
          <p className="mt-6 text-[15px]" data-testid="season-previous">
            Last week ({day(s.previous.season.start)}):{" "}
            <strong>{s.previous.callers[0] ? `${short(s.previous.callers[0].caller)} topped callers` : "no caller qualified"}</strong>
            {" · "}
            <strong>{s.previous.traders[0] ? `${short(s.previous.traders[0].wallet)} topped traders` : "no trader qualified"}</strong>.
          </p>
        )}
      </section>
    </div>
  );
}

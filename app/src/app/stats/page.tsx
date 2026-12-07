import type { Metadata } from "next";
import Link from "next/link";
import { getStats } from "@/lib/server/activity";
import { getCommunity } from "@/lib/server/community";
import { explorerAddress, explorerTx, G2_ENABLED } from "@/lib/env";
import type { LedgerRow, Origin } from "@/lib/ledger";
import { CRIER_PROGRAM_ID, PM_AMM_PROGRAM_ID } from "@crier/core";

export const metadata: Metadata = { title: "Traction" };
export const dynamic = "force-dynamic";

const ORIGIN: Record<Origin, string> = { independent: "Independent", self: "Caller on own call", builder: "Crier team" };
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const n = (v: number, d = 0) => v.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const DAY = 86_400;

function ago(t: number | null, now: number) {
  if (!t) return "—";
  const s = Math.max(0, now - t);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < DAY) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / DAY)}d`;
}

/** mUSDC volume per UTC day for the last `days` days, oldest first. */
function dailyVolume(rows: LedgerRow[], now: number, days = 14) {
  const today = Math.floor(now / DAY);
  const out = Array.from({ length: days }, (_, i) => ({ day: today - days + 1 + i, usdc: 0 }));
  for (const r of rows) {
    if (!r.blockTime) continue;
    const slot = out.find((d) => d.day === Math.floor(r.blockTime! / DAY));
    if (slot) slot.usdc += r.usdc;
  }
  // Start at the first day with any trade, so a young project is not a row of empty bars.
  const first = out.findIndex((d) => d.usdc > 0);
  return first > 0 ? out.slice(Math.min(first, days - 7)) : out;
}

function Figure({ label, value, sub, testId }: { label: string; value: string; sub: string; testId: string }) {
  return (
    <div className="border-white/15 px-1 py-7 sm:px-7 [&:not(:first-child)]:border-l">
      <p className="font-mono text-[12px] tracking-[0.1em] text-paper/60 uppercase">{label}</p>
      <p className="display mt-5 text-[56px] sm:text-[72px]" data-testid={testId}>
        {value}
      </p>
      <p className="mt-4 font-mono text-[13px] text-accent">{sub}</p>
    </div>
  );
}

export default async function StatsPage() {
  // The community line never holds the page: if its scan is slow it shows on the next load (the result stays cached).
  const [s, community] = await Promise.all([
    getStats().catch(() => null),
    Promise.race([getCommunity().catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 4_000))]),
  ]);
  if (!s)
    return (
      <div className="wrap py-20">
        <p className="text-rust">Could not read devnet right now. Reload in a minute.</p>
      </div>
    );
  const now = s.updatedAt;
  const rows = s.ledger.rows;
  const backs = rows.filter((r) => r.label === "Back").length;
  const fades = rows.filter((r) => r.label === "Fade").length;
  const days = dailyVolume(rows, now);
  const maxDay = Math.max(1, ...days.map((d) => d.usdc));
  const kinds = [
    { label: "Instant wallet (in-browser)", value: s.traders.burner, color: "#FF6000" },
    { label: "Own wallet (Solflare, Phantom, Backpack…)", value: s.traders.connected, color: "#FFA559" },
    { label: "Elsewhere (e.g. pm-AMM SDK)", value: s.traders.other, color: "#3a3734" },
  ];
  const totalKinds = Math.max(1, kinds.reduce((a, k) => a + k.value, 0));
  const R = 70;
  const C = 2 * Math.PI * R;
  let offset = 0;
  const firstTrade = rows.reduce<number | null>((m, r) => (r.blockTime && (!m || r.blockTime < m) ? r.blockTime : m), null);

  return (
    <>
      <div className="bg-ink text-paper">
        <div className="wrap pt-12 pb-20 md:pt-20">
          <div className="flex flex-wrap items-end justify-between gap-8">
            <h1 className="display text-[72px] sm:text-[120px] xl:text-[150px]">
              Traction,
              <br />
              in the open.
            </h1>
            <div className="space-y-3 text-right">
              <p className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 font-mono text-[13px]">
                <span className="live-dot" aria-hidden /> Read from devnet{" "}
                <span suppressHydrationWarning>{new Date(s.updatedAt * 1000).toUTCString().slice(17, 22)} UTC</span>
              </p>
              <p className="font-mono text-[13px] text-paper/50">
                {firstTrade ? `First trade ${new Date(firstTrade * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} / ` : ""}
                Solana devnet
              </p>
            </div>
          </div>
          {s.partial && <p className="mt-4 font-mono text-[13px] text-fade">Older history is still being read; totals grow on the next refresh.</p>}

          <div className="mt-14 grid grid-cols-2 border-y border-white/15 lg:grid-cols-4">
            <Figure
              label="Unique wallets"
              value={n(s.traders.total)}
              sub={`${n(s.traders.burner)} instant · ${n(s.traders.connected)} own wallet`}
              testId="stat-traders"
            />
            <Figure label="Trades" value={n(s.trades)} sub={`Back ${n(backs)} · Fade ${n(fades)}`} testId="stat-trades" />
            <Figure
              label="mUSDC volume"
              value={n(s.volumeUsdc)}
              sub={s.trades ? `avg ${n(s.volumeUsdc / s.trades, 1)} / trade` : "no trades yet"}
              testId="stat-volume"
            />
            <Figure label="mUSDC fees to callers" value={n(s.creatorFeesUsdc, 2)} sub="1% of every trade, 80% to the caller" testId="stat-fees" />
          </div>
          <p className="mt-4 font-mono text-[13px] text-paper/60" data-testid="stat-calls">
            {n(s.calls.total)} calls by {n(s.calls.callers)} callers / {n(s.calls.open)} open / {n(s.calls.settled)} settled
          </p>
          {community && (
            <p className="mt-1.5 font-mono text-[13px] text-paper/60" data-testid="stat-community">
              {n(community.follows)} follows of {n(community.followedCallers)} callers / {n(community.telegramWallets)} wallets on Telegram alerts
              {G2_ENABLED &&
                ` / ${n(community.copyVaults)} copy vaults (${n(community.copiesExecuted)} copies) / ${n(community.stakesOpen)} stakes locking ${n(community.stakedUsdc, 2)} mUSDC`}
            </p>
          )}

          <div className="mt-12 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section className="rounded-[28px] bg-char p-6 sm:p-8" aria-label="Daily volume">
              <h2 className="display text-[26px]">Daily volume (mUSDC)</h2>
              <div className="mt-8 flex h-56 items-end gap-2">
                {days.map((d, i) => (
                  <div key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                    <span className="num text-[11px] text-paper/50">{d.usdc > 0 ? n(d.usdc) : ""}</span>
                    <div
                      title={`${new Date(d.day * DAY * 1000).toISOString().slice(0, 10)}: ${n(d.usdc, 2)} mUSDC`}
                      className={`w-full rounded-lg ${i === days.length - 1 ? "bg-accent" : "bg-char-2"}`}
                      style={{ height: `${Math.max(3, (d.usdc / maxDay) * 100)}%` }}
                    />
                    <span className="font-mono text-[11px] text-paper/50">
                      {new Date(d.day * DAY * 1000).toLocaleDateString("en-US", { day: "numeric", timeZone: "UTC" })}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-3 font-mono text-[11px] text-paper/40">Day of month, UTC. Today in orange.</p>
            </section>

            <section className="rounded-[28px] bg-char p-6 sm:p-8" aria-label="Wallets by kind">
              <h2 className="display text-[26px]">Wallets by kind</h2>
              <svg viewBox="0 0 200 200" className="mx-auto mt-6 h-48 w-48 -rotate-90" aria-hidden>
                <circle cx="100" cy="100" r={R} fill="none" stroke="#2A2A2A" strokeWidth="26" />
                {kinds.map((k) => {
                  const len = (k.value / totalKinds) * C;
                  const el = (
                    <circle
                      key={k.label}
                      cx="100"
                      cy="100"
                      r={R}
                      fill="none"
                      stroke={k.color}
                      strokeWidth="26"
                      strokeDasharray={`${len} ${C - len}`}
                      strokeDashoffset={-offset}
                    />
                  );
                  offset += len;
                  return el;
                })}
              </svg>
              <ul className="mt-6 space-y-2.5 text-[14px]" data-testid="stat-wallets">
                {kinds.map((k) => (
                  <li key={k.label} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-paper/80">
                      <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: k.color }} />
                      {k.label}
                    </span>
                    <span className="num shrink-0">
                      {n(k.value)} · {Math.round((k.value / totalKinds) * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="mt-16" aria-labelledby="ledger">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="ledger" className="display text-[44px] sm:text-[56px]">
                Every trade
              </h2>
              <a className="font-mono text-[13px] text-accent underline-offset-4 hover:underline" href="/api/stats/trades" data-testid="ledger-json">
                Download all as JSON ↓
              </a>
            </div>

            <table className="mt-6 w-full max-w-2xl text-left text-[14px]" data-testid="origin-totals">
              <thead className="font-mono text-[12px] text-paper/50">
                <tr>
                  <th className="py-1.5 font-normal">Who</th>
                  <th className="py-1.5 text-right font-normal">Trades</th>
                  <th className="py-1.5 text-right font-normal">mUSDC</th>
                  <th className="py-1.5 text-right font-normal">Wallets</th>
                </tr>
              </thead>
              <tbody className="num">
                {(["independent", "self", "builder"] as Origin[]).map((o) => (
                  <tr key={o} className="border-t border-white/10" data-testid={`origin-${o}`}>
                    <td className="py-2 font-sans">{ORIGIN[o]}</td>
                    <td className="py-2 text-right">{n(s.ledger.byOrigin[o].trades)}</td>
                    <td className="py-2 text-right">{n(s.ledger.byOrigin[o].volumeUsdc, 2)}</td>
                    <td className="py-2 text-right">{n(s.ledger.byOrigin[o].traders)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-8 overflow-x-auto">
              <table className="w-full min-w-[46rem] text-left text-[15px]" data-testid="ledger-table">
                <thead className="sr-only">
                  <tr>
                    <th>Age</th>
                    <th>Trade</th>
                    <th>Call</th>
                    <th>mUSDC</th>
                    <th>Wallet</th>
                    <th>Who</th>
                    <th>Tx</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 150).map((r) => (
                    <tr key={`${r.signature}-${r.label}`} className="border-t border-white/10" data-testid="ledger-row">
                      <td className="num py-3.5 pr-4 text-[13px] whitespace-nowrap text-paper/50" title={r.blockTime ? new Date(r.blockTime * 1000).toISOString() : ""}>
                        {ago(r.blockTime, now)}
                      </td>
                      <td className={`py-3.5 pr-4 text-[14px] font-semibold whitespace-nowrap ${r.label === "Fade" ? "text-fade" : ""}`}>{r.label}</td>
                      <td className="py-3.5 pr-4">
                        <Link className="underline-offset-4 hover:underline" href={`/c/${r.call}`}>
                          {r.headline}
                        </Link>
                      </td>
                      <td className="num py-3.5 pr-4 text-right">{n(r.usdc, 2)}</td>
                      <td className="py-3.5 pr-4 text-[13px] whitespace-nowrap">
                        <a className="num underline-offset-2 hover:underline" href={explorerAddress(r.trader)} target="_blank" rel="noreferrer">
                          {short(r.trader)}
                        </a>{" "}
                        <span className="text-paper/40">{r.wallet}</span>
                      </td>
                      <td className="py-3.5 pr-4 text-[13px] whitespace-nowrap text-paper/60">{ORIGIN[r.origin]}</td>
                      <td className="py-3.5 text-[13px] whitespace-nowrap">
                        <a className="num text-accent underline-offset-2 hover:underline" href={explorerTx(r.signature)} target="_blank" rel="noreferrer">
                          {short(r.signature)} ↗
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length === 0 && <p className="mt-6 text-paper/60">No trades yet. The first one shows up here within a minute.</p>}
              {rows.length > 150 && <p className="mt-3 font-mono text-[13px] text-paper/50">Showing the latest 150 of {n(rows.length)}. The JSON has all of them.</p>}
            </div>
          </section>
        </div>
      </div>

      <section id="methodology" className="wrap grid gap-8 py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <h2 className="display text-[56px] sm:text-[72px]">Methodology</h2>
        <div className="max-w-prose space-y-5 text-[17px] leading-relaxed text-ink-soft">
          <p>
            Calls are the accounts of the{" "}
            <a className="text-ink underline" href={explorerAddress(CRIER_PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">
              Crier program
            </a>
            . Trades are successful{" "}
            <a className="text-ink underline" href={explorerAddress(PM_AMM_PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">
              pm-AMM
            </a>{" "}
            swaps on those markets, found with getSignaturesForAddress on each market and read one transaction at a time. Volume is
            each trader&apos;s mUSDC change. Totals refresh about once a minute.
          </p>
          <p>
            A unique wallet is a distinct signer of at least one of those swaps. The wallet kind is tagged by the Crier app when a
            wallet first loads; wallets it never saw are counted as &ldquo;elsewhere&rdquo;.
          </p>
          <p>
            Caller fees are the token accounts the Crier program controls for each caller, plus what callers already withdrew.
            Trades by wallets the Crier team runs, and by callers on their own calls, are labelled so they can be left out. mUSDC is a
            devnet test token with no value.
          </p>
        </div>
      </section>
    </>
  );
}

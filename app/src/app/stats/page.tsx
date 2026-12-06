import type { Metadata } from "next";
import { getStats } from "@/lib/server/activity";
import { explorerAddress } from "@/lib/env";
import { CRIER_PROGRAM_ID, PM_AMM_PROGRAM_ID } from "@crier/core";

export const metadata: Metadata = { title: "Traction" };
export const dynamic = "force-dynamic";

const n = (v: number, d = 0) => v.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });

function Figure({ value, label, testId }: { value: string; label: string; testId?: string }) {
  return (
    <div className="border-t border-rule pt-3">
      <p className="font-display text-6xl font-black leading-none" data-testid={testId}>
        {value}
      </p>
      <p className="mt-1 text-sm text-ink-soft">{label}</p>
    </div>
  );
}

export default async function StatsPage() {
  const s = await getStats().catch(() => null);
  if (!s) return <p className="pt-8 text-fade-deep">Could not read devnet right now. Reload in a minute.</p>;
  return (
    <div className="pt-4">
      <h1 className="font-display text-6xl font-black leading-[0.9] tracking-tight">Traction</h1>
      <p className="mt-3 max-w-xl text-ink-soft">
        Everything here is read from Solana devnet: Crier call accounts, pm-AMM swap transactions on their markets, and the
        caller fee accounts. Updated {new Date(s.updatedAt * 1000).toUTCString()}.
        {s.partial && " Older history is still being read, so totals will grow on the next refresh."}
      </p>

      <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
        <Figure value={n(s.calls.total)} label={`calls by ${n(s.calls.callers)} callers`} testId="stat-calls" />
        <Figure value={n(s.trades)} label="trades on pm-AMM" testId="stat-trades" />
        <Figure value={n(s.volumeUsdc)} label="mUSDC traded" testId="stat-volume" />
        <Figure value={n(s.traders.total)} label="unique traders" testId="stat-traders" />
        <Figure value={n(s.creatorFeesUsdc, 2)} label="mUSDC earned by callers" />
        <Figure value={`${n(s.calls.open)} / ${n(s.calls.settled)}`} label="open and settled calls" />
      </div>

      <section className="mt-10 max-w-prose text-sm leading-relaxed text-ink-soft">
        <h2 className="font-semibold text-ink">Traders by wallet type</h2>
        <p className="mt-1" data-testid="stat-wallets">
          {n(s.traders.burner)} used the in-browser test wallet, {n(s.traders.connected)} connected their own wallet
          (Solflare, Phantom, Backpack), and {n(s.traders.other)} traded these markets from elsewhere, for example the
          pm-AMM SDK.
        </p>
        <h2 className="mt-6 font-semibold text-ink">Method</h2>
        <p className="mt-1">
          Calls are the accounts of the{" "}
          <a className="underline" href={explorerAddress(CRIER_PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">
            Crier program
          </a>
          . Trades are successful{" "}
          <a className="underline" href={explorerAddress(PM_AMM_PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">
            pm-AMM
          </a>{" "}
          swap instructions on those markets; volume is each trader&apos;s mUSDC change. Caller earnings are the fee accounts
          the Crier program controls plus what callers already withdrew. The wallet type is tagged by the Crier app when a
          wallet first loads. All amounts are devnet test tokens.
        </p>
      </section>
    </div>
  );
}

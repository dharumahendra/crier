"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PublicKey } from "@solana/web3.js";
import {
  FEEDS,
  buildCreateCallIxs,
  callPda,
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
import { useActiveWallet } from "@/wallet/WalletContext";
import { useLivePrice, useNow } from "@/components/hooks";
import { OddsBar } from "@/components/OddsBar";
import { deadline, usd } from "@/components/format";
import { presetEnd, toLocalInput, type ExpiryPreset } from "@/components/expiry";

const PRESETS: { id: ExpiryPreset; label: string }[] = [
  { id: "1h", label: "In 1 hour" },
  { id: "4h", label: "In 4 hours" },
  { id: "close", label: "4pm New York" },
  { id: "custom", label: "Pick a time" },
];

function Choice<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`rounded-full px-4 py-2 text-sm font-semibold ${
            value === o.id ? "bg-ink text-paper" : "bg-white text-ink-soft hover:bg-paper-deep"
          }`}
        >
          {o.label}
        </button>
      ))}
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
  const [liquidity, setLiquidity] = useState("200");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { live } = useLivePrice(asset);

  // Suggest a target 2% away from spot when the asset changes.
  useEffect(() => setTarget(""), [asset]);
  useEffect(() => {
    if (live && target === "") {
      const t = live.price * (direction === "above" ? 1.02 : 0.98);
      setTarget(t >= 1000 ? String(Math.round(t / 50) * 50) : t.toFixed(2));
    }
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
  const odds =
    input && targetNum > 0 && endTs > now
      ? initialPriceBps({ ...input, sigmaBps: FEEDS[asset].sigmaBps }) / 10_000
      : null;
  const notEnough = wallet.balances ? liquidityNum > wallet.balances.usdc : false;
  const canSubmit = !!check?.ok && wallet.status === "ready" && !busy && !notEnough;

  const submit = async () => {
    if (!input || !wallet.publicKey) return;
    setBusy("Preparing your call…");
    setError(null);
    try {
      const r = await fetch("/api/relay");
      const { relayer, error: relayErr } = await r.json();
      if (!relayer) throw new Error(relayErr ?? "Call creation is unavailable right now.");
      const clients = getClients();
      const marketId = await pickMarketId(clients);
      const fresh = Math.floor(Date.now() / 1000);
      const built = await buildCreateCallIxs(clients, {
        ...input,
        now: fresh,
        caller: wallet.publicKey,
        payer: new PublicKey(relayer),
        marketId,
      });
      setBusy("Sign in your wallet…");
      const tx = await wallet.signForRelay(built.instructions, new PublicKey(relayer));
      setBusy("Opening the market on Solana…");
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
      await wallet.refresh();
      router.push(`/c/${callPda(built.market).toBase58()}?new=1`);
    } catch (e) {
      setError(friendlyError(e));
      setBusy(null);
    }
  };

  return (
    <form
      className="space-y-7"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-ink-soft">Asset</legend>
        <Choice label="Asset" value={asset} onChange={setAsset} options={[{ id: "SOL", label: "SOL" }, { id: "BTC", label: "BTC" }]} />
        <p className="text-sm text-ink-soft" data-testid="spot">
          {live ? <>Pyth price now {usd(live.price)}</> : "Reading the Pyth price…"}
        </p>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-ink-soft">Your call</legend>
        <div className="flex flex-wrap items-center gap-3">
          <Choice
            label="Direction"
            value={direction}
            onChange={setDirection}
            options={[
              { id: "above", label: "Above" },
              { id: "below", label: "Below" },
            ]}
          />
          <label className="flex items-center gap-2">
            <span className="text-lg font-semibold">$</span>
            <input
              aria-label="Target price in USD"
              data-testid="target"
              inputMode="decimal"
              value={target}
              onChange={(e) => setTarget(e.target.value.replace(/[^0-9.]/g, ""))}
              className="w-40 rounded-2xl border border-rule bg-white px-4 py-2 font-display text-3xl font-extrabold focus:border-ink focus:outline-none"
            />
          </label>
        </div>
        {errorFor("target") && <p className="text-sm text-fade-deep">{errorFor("target")}</p>}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-ink-soft">Settles at</legend>
        <Choice label="Expiry" value={preset} onChange={setPreset} options={PRESETS} />
        {preset === "custom" && (
          <input
            type="datetime-local"
            aria-label="Custom expiry"
            data-testid="custom-expiry"
            value={custom || toLocalInput(now + 3600)}
            onChange={(e) => setCustom(e.target.value)}
            className="rounded-2xl border border-rule bg-white px-4 py-2"
          />
        )}
        {endTs > 0 && <p className="text-sm text-ink-soft">{deadline(endTs)}</p>}
        {errorFor("endTs") && <p className="text-sm text-fade-deep">{errorFor("endTs")}</p>}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-ink-soft">Starting liquidity</legend>
        <label className="flex items-center gap-2">
          <input
            aria-label="Starting liquidity in mUSDC"
            data-testid="liquidity"
            inputMode="decimal"
            value={liquidity}
            onChange={(e) => setLiquidity(e.target.value.replace(/[^0-9.]/g, ""))}
            className="w-28 rounded-2xl border border-rule bg-white px-4 py-2 font-semibold focus:border-ink focus:outline-none"
          />
          <span className="text-ink-soft">mUSDC from your wallet</span>
        </label>
        <p className="text-sm text-muted">
          This seeds the market so people can trade right away. You get it back, plus or minus the market&apos;s moves, after
          settlement. Crier pays the network fees.
        </p>
        {errorFor("liquidityUsdc") && <p className="text-sm text-fade-deep">{errorFor("liquidityUsdc")}</p>}
        {notEnough && <p className="text-sm text-fade-deep">Your wallet has less mUSDC than this.</p>}
      </fieldset>

      {input && targetNum > 0 && (
        <section aria-label="Preview" className="rounded-3xl bg-white p-5" data-testid="preview">
          <p className="font-display text-4xl font-black leading-none">{headline(asset, direction, targetNum)}</p>
          <p className="mt-1 text-sm text-ink-soft">{endTs > now ? deadline(endTs) : ""}</p>
          {odds !== null && (
            <div className="mt-4">
              <OddsBar yes={Math.min(0.97, Math.max(0.03, odds))} />
              <p className="mt-2 text-xs text-muted">Opening odds from the current price and recent volatility. Traders move them from there.</p>
            </div>
          )}
        </section>
      )}

      {errorFor("price") && <p className="text-sm text-fade-deep">{errorFor("price")}</p>}
      {error && (
        <p role="alert" className="text-sm text-fade-deep" data-testid="create-error">
          {error}
        </p>
      )}

      <button
        type="submit"
        data-testid="create-submit"
        disabled={!canSubmit}
        className="w-full rounded-2xl bg-ink px-5 py-4 font-display text-2xl font-extrabold text-paper hover:bg-ink-soft disabled:opacity-40"
      >
        {busy ?? (wallet.status !== "ready" ? "Setting up your wallet…" : "Publish this call")}
      </button>
    </form>
  );
}

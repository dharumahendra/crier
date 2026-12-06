"use client";
import { useCallback, useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { decodeMarket, fetchPosition, type MarketState, type Position } from "@crier/core";
import { getClients } from "@/lib/clients";
import { useActiveWallet } from "@/wallet/WalletContext";

/** Live pm-AMM market state (odds move as people trade). */
export function useMarket(address: string | null) {
  const { connection } = useActiveWallet();
  const [market, setMarket] = useState<MarketState | null>(null);
  const reload = useCallback(async () => {
    if (!address) return;
    const info = await connection.getAccountInfo(new PublicKey(address)).catch(() => null);
    if (info) setMarket(decodeMarket(info.data));
  }, [address, connection]);
  useEffect(() => {
    if (!address) return;
    void reload();
    const sub = connection.onAccountChange(new PublicKey(address), (i) => setMarket(decodeMarket(i.data)), {
      commitment: "confirmed",
    });
    const poll = setInterval(reload, 20_000);
    return () => {
      clearInterval(poll);
      void connection.removeAccountChangeListener(sub);
    };
  }, [address, connection, reload]);
  return { market, reload };
}

/** The active wallet's YES / NO / mUSDC for one market. */
export function usePosition(market: MarketState | null) {
  const { publicKey } = useActiveWallet();
  const [position, setPosition] = useState<Position | null>(null);
  const yes = market?.yesMint.toBase58();
  const no = market?.noMint.toBase58();
  const reload = useCallback(async () => {
    if (!publicKey || !yes || !no) return;
    const p = await fetchPosition(getClients(), publicKey, { yesMint: new PublicKey(yes), noMint: new PublicKey(no) }).catch(
      () => null,
    );
    if (p) setPosition(p);
  }, [publicKey, yes, no]);
  useEffect(() => {
    setPosition(null);
    void reload();
  }, [reload]);
  return { position, reload };
}

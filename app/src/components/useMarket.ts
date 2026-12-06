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
  const read = useCallback(async () => {
    if (!publicKey || !yes || !no) return null;
    return fetchPosition(getClients(), publicKey, { yesMint: new PublicKey(yes), noMint: new PublicKey(no) }).catch(() => null);
  }, [publicKey, yes, no]);

  /**
   * Re-read the position. After a transaction pass the position seen before it:
   * right after confirmation an RPC node can still serve the old balances (or a 429),
   * so keep reading until they change, for up to ~15 s.
   */
  const reload = useCallback(
    async (before?: Position | null) => {
      const same = (p: Position) => before && p.yesRaw === before.yesRaw && p.noRaw === before.noRaw;
      for (let i = 0; i < (before ? 10 : 1); i++) {
        const p = await read();
        if (p) setPosition(p);
        if (p && !same(p)) return;
        await new Promise((r) => setTimeout(r, 1500));
      }
    },
    [read],
  );

  useEffect(() => {
    setPosition(null);
    void reload();
    const poll = setInterval(() => void reload(), 20_000);
    return () => clearInterval(poll);
  }, [reload]);
  return { position, reload };
}

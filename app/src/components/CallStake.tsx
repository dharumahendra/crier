"use client";
import { useCallback, useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { fetchStake, type StakeAccount } from "@crier/core";
import { getClients } from "@/lib/clients";

/** B1 stage 2: the caller's locked stake on this call, read from its program account. */
export function useStake(call: string, everyMs = 30_000) {
  const [stake, setStake] = useState<StakeAccount | null | undefined>(undefined);
  const load = useCallback(async () => {
    try {
      setStake(await fetchStake(getClients().connection, new PublicKey(call)));
    } catch {
      /* keep the last value */
    }
  }, [call]);
  useEffect(() => {
    if (everyMs <= 0) return; // feature off: no RPC reads
    void load();
    const t = setInterval(load, everyMs);
    return () => clearInterval(t);
  }, [load, everyMs]);
  return { stake, reload: load };
}

"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { copyTraderUsdc, fetchCopyVaults, tokenAmount, toUsdc, type CopyVaultAccount } from "@crier/core";
import { getClients } from "@/lib/clients";
import { HOUSE_CALLER } from "@/lib/env";
import { shortAddr } from "./format";
import { useActiveWallet } from "@/wallet/WalletContext";

const n2 = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** D2 on /me: the wallet's copy vaults, each linking to its caller's profile (where it is managed). */
export function CopyVaultList() {
  const wallet = useActiveWallet();
  const me = wallet.publicKey;
  const [rows, setRows] = useState<{ vault: CopyVaultAccount; idle: bigint }[] | null>(null);
  useEffect(() => {
    if (!me) return;
    const conn = getClients().connection;
    void (async () => {
      try {
        const vaults = await fetchCopyVaults(conn, { follower: me });
        const infos = vaults.length ? await conn.getMultipleAccountsInfo(vaults.map((v) => copyTraderUsdc(v.address))) : [];
        setRows(vaults.map((vault, i) => ({ vault, idle: tokenAmount(infos[i]?.data) ?? 0n })));
      } catch {
        setRows(null);
      }
    })();
  }, [me]);
  if (!rows?.length) return null;
  return (
    <div className="mt-5 border-t border-white/10 pt-4" data-testid="copy-vaults">
      <p className="font-mono text-[11px] tracking-[0.12em] text-paper/60 uppercase">Copying</p>
      <ul className="mt-2 space-y-1.5 text-[14px]">
        {rows.map(({ vault: v, idle }) => {
          const caller = v.caller.toBase58();
          return (
            <li key={v.address.toBase58()}>
              <Link href={`/u/${caller}`} className="flex items-center justify-between gap-3 hover:text-accent">
                <span className="truncate">
                  {caller === HOUSE_CALLER ? "Crier house" : shortAddr(caller)} · {v.fade ? "Fade" : "Back"} {n2(toUsdc(v.amountPerCall))}
                  {!v.active && " · paused"}
                </span>
                <span className="num shrink-0 text-paper/70">
                  {v.open} open · {n2(toUsdc(idle))} idle
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

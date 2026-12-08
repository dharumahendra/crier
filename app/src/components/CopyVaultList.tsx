"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { CopyVaultDto } from "@/app/api/copy/vaults/route";
import { HOUSE_CALLER } from "@/lib/env";
import { shortAddr } from "./format";
import { useActiveWallet } from "@/wallet/WalletContext";

const n2 = (raw: string) => (Number(raw) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 2 });

/** D2 on /me: the wallet's copy vaults, each linking to its caller's profile (where it is managed). */
export function CopyVaultList() {
  const wallet = useActiveWallet();
  const me = wallet.publicKey?.toBase58() ?? null;
  const [rows, setRows] = useState<CopyVaultDto[] | null>(null);
  useEffect(() => {
    if (!me) return;
    let alive = true;
    // The server reads every vault in one scan shared for 15 s, so a vault opened
    // seconds ago can be missing from the first answer: refresh on the same beat.
    const load = () =>
      fetch(`/api/copy/vaults?follower=${me}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { vaults: CopyVaultDto[] } | null) => {
          if (alive && j) setRows(j.vaults);
        })
        .catch(() => {});
    void load();
    const t = setInterval(load, 15_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [me]);
  if (!rows?.length) return null;
  return (
    <div className="mt-5 border-t border-white/10 pt-4" data-testid="copy-vaults">
      <p className="font-mono text-[11px] tracking-[0.12em] text-paper/60 uppercase">Copying</p>
      <ul className="mt-2 space-y-1.5 text-[14px]">
        {rows.map((v) => (
          <li key={v.address}>
            <Link href={`/u/${v.caller}`} className="flex items-center justify-between gap-3 hover:text-accent">
              <span className="truncate">
                {v.caller === HOUSE_CALLER ? "Crier house" : shortAddr(v.caller)} · {v.fade ? "Fade" : "Back"} {n2(v.amountPerCall)}
                {!v.active && " · paused"}
              </span>
              <span className="num shrink-0 text-paper/70">
                {v.open} open · {n2(v.idle)} idle
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

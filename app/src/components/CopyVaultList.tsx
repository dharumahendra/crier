"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { CopyVaultDto } from "@/app/api/copy/vaults/route";
import { HOUSE_CALLER } from "@/lib/env";
import { shortAddr } from "./format";
import { useActiveWallet } from "@/wallet/WalletContext";
import { Icon } from "./ui";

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
    <section aria-label="Copy vaults" className="rounded-[22px] bg-char p-6" data-testid="copy-vaults">
      <p className="flex items-center gap-2 font-mono text-[11px] font-bold tracking-[0.16em] text-[#6fd39b] uppercase">
        <Icon name="play" className="h-4 w-4" /> Copy vault{rows.length > 1 ? "s" : ""}
      </p>
      <ul className="mt-2 divide-y divide-white/10">
        {rows.map((v) => (
          <li key={v.address} className="py-3">
            <p className="text-[18px] font-semibold">
              {v.active ? "Copying" : "Paused"} {v.caller === HOUSE_CALLER ? "Crier house" : shortAddr(v.caller)}
            </p>
            <p className="sr-only">
              {v.caller === HOUSE_CALLER ? "Crier house" : shortAddr(v.caller)} · {v.fade ? "Fade" : "Back"} {n2(v.amountPerCall)}
              {!v.active && " · paused"}
            </p>
            <p className="num mt-1 font-mono text-[11px] tracking-[0.1em] text-paper/55 uppercase" aria-hidden>
              {v.fade ? "Fade" : "Back"} {n2(v.amountPerCall)} per call · {n2(v.idle)} idle · {v.open} open
            </p>
            <Link href={`/u/${v.caller}#copy`} className="press mt-3 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/30 px-4 text-[14px] font-semibold hover:bg-white/10">
              Manage: pause, add, withdraw <Icon name="chevronRight" className="h-4 w-4" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
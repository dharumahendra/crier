import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { copyTraderUsdc, fetchCopyVaults, tokenAmount } from "@crier/core";
import { cached } from "@/lib/server/cache";
import { withRpc } from "@/lib/server/chain";

export const dynamic = "force-dynamic";

export interface CopyVaultDto {
  address: string;
  caller: string;
  amountPerCall: string;
  maxOpen: number;
  open: number;
  fade: boolean;
  active: boolean;
  executed: number;
  idle: string;
}

/**
 * D2: ?follower= -> that wallet's copy vaults with idle mUSDC (raw, as strings).
 * Server side because the browser RPC proxy does not allow getProgramAccounts.
 */
export async function GET(req: Request) {
  const follower = new URL(req.url).searchParams.get("follower") ?? "";
  let key: PublicKey;
  try {
    key = new PublicKey(follower);
  } catch {
    return NextResponse.json({ error: "Pass follower." }, { status: 400 });
  }
  const vaults = await cached(`copy:${follower}`, 15_000, async (): Promise<CopyVaultDto[]> => {
    const list = await withRpc((c) => fetchCopyVaults(c, { follower: key }));
    const infos = list.length ? await withRpc((c) => c.getMultipleAccountsInfo(list.map((v) => copyTraderUsdc(v.address)))) : [];
    return list.map((v, i) => ({
      address: v.address.toBase58(),
      caller: v.caller.toBase58(),
      amountPerCall: v.amountPerCall.toString(),
      maxOpen: v.maxOpen,
      open: v.open,
      fade: v.fade,
      active: v.active,
      executed: v.executed,
      idle: (tokenAmount(infos[i]?.data) ?? 0n).toString(),
    }));
  }).catch(() => null);
  if (!vaults) return NextResponse.json({ error: "Could not read devnet." }, { status: 502 });
  return NextResponse.json({ vaults }, { headers: { "cache-control": "no-store" } });
}

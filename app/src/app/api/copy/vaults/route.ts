import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { copyTraderUsdc, fetchCopyVaults, tokenAmount } from "@crier/core";
import { cached } from "@/lib/server/cache";
import { withRpc } from "@/lib/server/chain";
import { overIpLimit } from "@/lib/server/limits";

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

/** Every vault, read once per 15 s for all visitors (one scan, not one per wallet). */
const allVaults = () =>
  cached("copy:all", 15_000, async (): Promise<{ follower: string; dto: CopyVaultDto }[]> => {
    const list = await withRpc((c) => fetchCopyVaults(c, {}));
    const infos = list.length ? await withRpc((c) => c.getMultipleAccountsInfo(list.map((v) => copyTraderUsdc(v.address)))) : [];
    return list.map((v, i) => ({
      follower: v.follower.toBase58(),
      dto: {
        address: v.address.toBase58(),
        caller: v.caller.toBase58(),
        amountPerCall: v.amountPerCall.toString(),
        maxOpen: v.maxOpen,
        open: v.open,
        fade: v.fade,
        active: v.active,
        executed: v.executed,
        idle: (tokenAmount(infos[i]?.data) ?? 0n).toString(),
      },
    }));
  });

/**
 * D2: ?follower= -> that wallet's copy vaults with idle mUSDC (raw, as strings).
 * Server side because the browser RPC proxy does not allow getProgramAccounts.
 */
export async function GET(req: Request) {
  const follower = new URL(req.url).searchParams.get("follower") ?? "";
  try {
    new PublicKey(follower);
  } catch {
    return NextResponse.json({ error: "Pass follower." }, { status: 400 });
  }
  if (await overIpLimit(req.headers, "copy", 120).catch(() => false))
    return NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429 });
  const all = await allVaults().catch(() => null);
  if (!all) return NextResponse.json({ error: "Could not read devnet." }, { status: 502 });
  const vaults: CopyVaultDto[] = all.filter((v) => v.follower === follower).map((v) => v.dto);
  return NextResponse.json({ vaults }, { headers: { "cache-control": "no-store" } });
}

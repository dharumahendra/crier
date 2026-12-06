import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicKey } from "@solana/web3.js";
import { fetchCallView } from "@crier/core";
import { getSnapshot, withRpc } from "@/lib/server/chain";
import { cached } from "@/lib/server/cache";
import { SITE_URL } from "@/lib/env";
import { CallClient } from "./CallClient";

export const dynamic = "force-dynamic";

async function findCall(address: string) {
  const snap = await getSnapshot().catch(() => null);
  const hit = snap?.calls.find((c) => c.address === address);
  if (hit) return hit;
  let key: PublicKey;
  try {
    key = new PublicKey(address);
  } catch {
    return null;
  }
  // Newer than the snapshot (just created): read the account directly.
  const one = await cached(`call:${address}`, 5_000, () => withRpc((c) => fetchCallView(c, key))).catch(() => null);
  return one?.call ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ address: string }> }): Promise<Metadata> {
  const { address } = await params;
  const call = await findCall(address);
  if (!call) return { title: "Call not found" };
  const odds = call.yesPrice !== null ? ` Crowd says ${Math.round(call.yesPrice * 100)}%.` : "";
  const description = `Back it or fade it with test tokens on Solana devnet.${odds}`;
  return {
    title: call.headline,
    description,
    openGraph: { title: `${call.headline}?`, description, url: `${SITE_URL}/c/${address}`, type: "website" },
    twitter: { card: "summary_large_image", title: `${call.headline}?`, description },
  };
}

export default async function CallPage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const call = await findCall(address);
  if (!call) notFound();
  return <CallClient initial={call} url={`${SITE_URL}/c/${address}`} />;
}

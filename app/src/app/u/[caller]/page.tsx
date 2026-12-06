import type { Metadata } from "next";
import { PublicKey } from "@solana/web3.js";
import { notFound } from "next/navigation";
import { fetchConfig } from "@crier/core";
import { getSnapshot, withRpc } from "@/lib/server/chain";
import { cached } from "@/lib/server/cache";
import { ProfileClient } from "./ProfileClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ caller: string }> }): Promise<Metadata> {
  const { caller } = await params;
  return { title: `Caller ${caller.slice(0, 4)}…${caller.slice(-4)}` };
}

export default async function ProfilePage({ params }: { params: Promise<{ caller: string }> }) {
  const { caller } = await params;
  try {
    new PublicKey(caller);
  } catch {
    notFound();
  }
  const [snap, config] = await Promise.all([
    getSnapshot().catch(() => null),
    cached("config", 60_000, () => withRpc((c) => fetchConfig(c))).catch(() => null),
  ]);
  return (
    <ProfileClient
      caller={caller}
      initialCalls={snap?.calls.filter((c) => c.caller === caller) ?? []}
      initialRecord={snap?.callers[caller] ?? null}
      treasury={config?.treasury.toBase58() ?? null}
      feeSplitBps={config?.feeSplitBps ?? 2000}
    />
  );
}

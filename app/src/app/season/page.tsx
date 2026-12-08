import type { Metadata } from "next";
import { getSeason } from "@/lib/server/season";
import { AutoRefresh } from "@/components/AutoRefresh";
import { SeasonClient } from "./SeasonClient";

export const metadata: Metadata = { title: "Season" };
export const dynamic = "force-dynamic";

export default async function SeasonPage() {
  const s = await getSeason().catch(() => null);
  if (!s)
    return (
      <div className="wrap py-20">
        <AutoRefresh intervalMs={30_000} />
        <p className="text-rust">Could not read devnet right now. Retrying…</p>
      </div>
    );
  return (
    <>
      <AutoRefresh intervalMs={60_000} />
      <SeasonClient s={s} />
    </>
  );
}

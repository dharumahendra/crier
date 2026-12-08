import type { Metadata } from "next";
import { getSnapshot } from "@/lib/server/chain";
import { AutoRefresh } from "@/components/AutoRefresh";
import { getKv } from "@/lib/server/kv";
import { followerCounts } from "@/lib/server/follow";
import { CallersBoard, SORTS, type Sort } from "./CallersBoard";

export const metadata: Metadata = { title: "Callers" };
export const dynamic = "force-dynamic";

export default async function CallersPage({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  const { sort: sortParam } = await searchParams;
  const sort: Sort = sortParam && sortParam in SORTS ? (sortParam as Sort) : "hit";
  const snap = await getSnapshot().catch(() => null);
  if (!snap)
    return (
      <div className="bg-ink text-paper">
        <div className="wrap py-20">
          <AutoRefresh intervalMs={15_000} />
          <p className="text-fade">Could not read devnet right now. Retrying…</p>
        </div>
      </div>
    );
  const fans = await followerCounts(getKv(), Object.keys(snap.callers)).catch(() => ({}) as Record<string, number>);
  return (
    <div className="bg-ink text-paper">
      <AutoRefresh intervalMs={15_000} />
      <CallersBoard calls={snap.calls} callers={snap.callers} fans={fans} sort={sort} now={snap.now} />
    </div>
  );
}

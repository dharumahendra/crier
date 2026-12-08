"use client";
import { useMemo } from "react";
import { sortFeed } from "@crier/core";
import { useNow, useSnapshot } from "@/components/hooks";
import { useHistory, useLanding } from "@/components/landing/data";
import { LiveBoard, useSeasonRanks } from "@/components/landing/LiveBoard";

/** /live: the full live calls board (the landing shows its first rows). */
export function LiveClient() {
  const { data, error } = useSnapshot();
  const now = useNow();
  const landing = useLanding();
  const history = useHistory();
  const calls = useMemo(() => sortFeed(data?.calls ?? []), [data]);
  const { rankOf, picks } = useSeasonRanks(calls, data?.callers, now);
  return (
    <LiveBoard
      variant="page"
      data={data}
      error={error}
      now={now}
      calls={calls}
      landing={landing}
      history={history}
      rankOf={rankOf}
      picks={picks}
    />
  );
}

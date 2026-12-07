import type { CallView } from "@crier/core";

/** F4: what changed between two snapshots, as events for the bot. */
export const ENDING_SECS = 15 * 60;

export type NotifyEvent =
  | { type: "call_created"; call: CallView }
  | { type: "call_ending"; call: CallView }
  | { type: "call_resolved"; call: CallView };

export interface NotifierState {
  known: string[];
  ending: string[];
  resolved: string[];
}

/**
 * First run (no state): remember everything, send nothing, so a restart never
 * replays old news. Each call yields each event at most once.
 */
export function diffSnapshots(prev: NotifierState | null, calls: CallView[], now: number): { events: NotifyEvent[]; state: NotifierState } {
  const settled = (c: CallView) => c.phase === "resolved" && c.outcome !== "pending";
  const endingNow = (c: CallView) => c.phase === "live" && c.endTs > now && c.endTs - now <= ENDING_SECS;
  if (!prev)
    return {
      events: [],
      state: {
        known: calls.map((c) => c.address),
        ending: calls.filter((c) => endingNow(c) || c.endTs <= now).map((c) => c.address),
        resolved: calls.filter(settled).map((c) => c.address),
      },
    };
  const known = new Set(prev.known);
  const ending = new Set(prev.ending);
  const resolved = new Set(prev.resolved);
  const events: NotifyEvent[] = [];
  for (const c of calls) {
    if (!known.has(c.address) && c.phase === "live") events.push({ type: "call_created", call: c });
    if (!ending.has(c.address) && endingNow(c)) {
      events.push({ type: "call_ending", call: c });
      ending.add(c.address);
    }
    if (!resolved.has(c.address) && settled(c)) {
      events.push({ type: "call_resolved", call: c });
      resolved.add(c.address);
    }
    known.add(c.address);
  }
  // Keep the state to calls that still exist.
  const live = new Set(calls.map((c) => c.address));
  const keep = (s: Set<string>) => [...s].filter((a) => live.has(a));
  return { events, state: { known: keep(known), ending: keep(ending), resolved: keep(resolved) } };
}

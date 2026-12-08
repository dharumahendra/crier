/**
 * B4: fetch the signed Pyth update that is the first price at or after a call's
 * end_ts (prev_publish_time < end_ts <= publish_time). Pure helpers here; the
 * network/posting side lives in exact.ts. Pyth's APIs need a key since
 * 26 Aug 2026, sent as `Authorization: Bearer <PYTH_API_KEY>`.
 */

/** Benchmarks (long history) first, then Hermes (recent). */
export function updateUrls(feedIdHex: string, ts: number): string[] {
  const id = feedIdHex.replace(/^0x/, "");
  return [
    `https://benchmarks.pyth.network/v1/updates/price/${ts}?ids=${id}&encoding=base64&parsed=true`,
    `https://hermes.pyth.network/v2/updates/price/${ts}?ids[]=${id}&encoding=base64&parsed=true`,
  ];
}

interface UpdateResponse {
  binary?: { data?: string[] };
  parsed?: { price?: { publish_time?: number }; metadata?: { prev_publish_time?: number } }[];
}

/** The base64 update if it is exactly the one the program accepts, else null. */
export function pickFirstUpdateAfter(body: unknown, endTs: number): { data: string; publishTime: number } | null {
  const r = body as UpdateResponse;
  const data = r?.binary?.data?.[0];
  const p = r?.parsed?.[0];
  const publish = p?.price?.publish_time;
  const prev = p?.metadata?.prev_publish_time;
  if (!data || typeof publish !== "number" || typeof prev !== "number") return null;
  return prev < endTs && endTs <= publish ? { data, publishTime: publish } : null;
}

export async function fetchFirstUpdateAfter(
  feedIdHex: string,
  endTs: number,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ data: string; publishTime: number } | null> {
  for (const url of updateUrls(feedIdHex, endTs)) {
    try {
      const r = await fetchImpl(url, { headers: { authorization: `Bearer ${apiKey}` } });
      if (!r.ok) continue;
      const hit = pickFirstUpdateAfter(await r.json(), endTs);
      if (hit) return hit;
    } catch {
      /* try the next source */
    }
  }
  return null;
}

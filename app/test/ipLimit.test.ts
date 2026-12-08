import { describe, expect, it } from "vitest";
import { MemoryStore, overIpLimit } from "../src/lib/server/limits";

const h = (ip: string) => new Headers({ "x-forwarded-for": `${ip}, 10.0.0.1` });

describe("overIpLimit", () => {
  it("allows N requests per minute per IP and bucket, then refuses", async () => {
    const store = new MemoryStore();
    const now = 1_800_000_000_000;
    for (let i = 0; i < 3; i++) expect(await overIpLimit(h("1.1.1.1"), "pnl", 3, { store, now })).toBe(false);
    expect(await overIpLimit(h("1.1.1.1"), "pnl", 3, { store, now })).toBe(true);
    // Other IPs, other buckets and the next minute are unaffected.
    expect(await overIpLimit(h("2.2.2.2"), "pnl", 3, { store, now })).toBe(false);
    expect(await overIpLimit(h("1.1.1.1"), "copy", 3, { store, now })).toBe(false);
    expect(await overIpLimit(h("1.1.1.1"), "pnl", 3, { store, now: now + 60_000 })).toBe(false);
  });
});

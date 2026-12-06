import { describe, expect, it } from "vitest";
import { checkRelay, RELAY } from "../src/lib/server/relayPolicy";
import { MemoryStore } from "../src/lib/server/limits";

const base = { caller: "C1", ip: "1.1.1.1", relayerLamports: 3_000_000_000, now: Date.UTC(2026, 11, 6, 10) };

async function make(store: MemoryStore, over: Partial<typeof base> = {}) {
  const d = await checkRelay({ ...base, ...over, store });
  if (d.ok) await d.commit();
  return d;
}

describe("checkRelay", () => {
  it("TC-R05 the 6th call from one wallet in an hour gets 429", async () => {
    const store = new MemoryStore();
    for (let i = 0; i < RELAY.perWalletPerHour; i++) expect((await make(store, { ip: `ip${i}` })).ok).toBe(true);
    expect(await make(store, { ip: "ip-x" })).toMatchObject({ ok: false, status: 429 });
  });

  it("limits per IP", async () => {
    const store = new MemoryStore();
    for (let i = 0; i < RELAY.perIpPerHour; i++) expect((await make(store, { caller: `C${i}` })).ok).toBe(true);
    expect(await make(store, { caller: "Cx" })).toMatchObject({ ok: false, status: 429 });
  });

  it("pauses below the relayer balance floor", async () => {
    expect(await make(new MemoryStore(), { relayerLamports: RELAY.floorLamports - 1 })).toMatchObject({ ok: false, status: 503 });
  });

  it("enforces the daily budget", async () => {
    const store = new MemoryStore();
    await store.incr("relay:day:2026-12-06", 86_400, RELAY.dailyCalls);
    expect(await make(store)).toMatchObject({ ok: false, status: 503 });
  });

  it("does not consume limits until commit", async () => {
    const store = new MemoryStore();
    for (let i = 0; i < 10; i++) expect((await checkRelay({ ...base, store })).ok).toBe(true);
  });
});

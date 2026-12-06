import { describe, expect, it } from "vitest";
import { checkDrip, DRIP } from "../src/lib/server/drip";
import { MemoryStore } from "../src/lib/server/limits";

const base = { wallet: "W1", ip: "1.1.1.1", walletLamports: 0, dripLamports: 1_000_000_000, now: Date.UTC(2026, 11, 6, 10) };

describe("checkDrip", () => {
  it("allows a first drip to an empty wallet", async () => {
    expect(await checkDrip({ ...base, store: new MemoryStore() })).toEqual({ ok: true });
  });

  it("refuses wallets that already have SOL", async () => {
    const r = await checkDrip({ ...base, store: new MemoryStore(), walletLamports: DRIP.maxBalanceLamports });
    expect(r).toMatchObject({ ok: false, status: 400 });
  });

  it("one drip per wallet per day", async () => {
    const store = new MemoryStore();
    await checkDrip({ ...base, store });
    expect(await checkDrip({ ...base, store, ip: "2.2.2.2" })).toMatchObject({ ok: false, status: 429 });
  });

  it("caps drips per IP per hour", async () => {
    const store = new MemoryStore();
    for (let i = 0; i < DRIP.perIpPerHour; i++) expect((await checkDrip({ ...base, store, wallet: `W${i}` })).ok).toBe(true);
    expect(await checkDrip({ ...base, store, wallet: "Wx" })).toMatchObject({ ok: false, status: 429 });
  });

  it("stops at the wallet floor", async () => {
    const r = await checkDrip({ ...base, store: new MemoryStore(), dripLamports: DRIP.floorLamports + DRIP.lamports - 1 });
    expect(r).toMatchObject({ ok: false, status: 503 });
  });

  it("stops at the daily budget and does not consume counters on refusal", async () => {
    const store = new MemoryStore();
    await store.incr(`drip:day:2026-12-06`, 86_400, DRIP.dailyLamports);
    expect(await checkDrip({ ...base, store })).toMatchObject({ ok: false, status: 503 });
    expect(await store.get("drip:w:W1:2026-12-06")).toBe(0);
  });

  it("memory windows expire", async () => {
    let t = 0;
    const store = new MemoryStore(() => t);
    await store.incr("k", 10);
    t = 10_001;
    expect(await store.get("k")).toBe(0);
  });
});

import { describe, expect, it, vi } from "vitest";
import { MemoryKv } from "../src/lib/server/kv";

vi.mock("server-only", () => ({}));
vi.mock("../src/lib/server/chain", () => ({ withRpc: () => Promise.reject(new Error("no rpc in tests")) }));
vi.mock("@crier/core", async (orig) => ({
  ...(await orig<typeof import("@crier/core")>()),
  // A "tx" here is just the flow it should produce.
  parseWalletFlows: (sig: string, tx: { m: string; d: number } | null) =>
    tx ? [{ signature: sig, ts: 1, market: tx.m, kind: "swap", usdcIn: tx.d < 0 ? -tx.d : 0, usdcOut: tx.d > 0 ? tx.d : 0 }] : [],
}));
const { walletFlows } = await import("../src/lib/server/costIndex");

function fakeRpc(chain: { signature: string; tx: unknown }[]) {
  const calls = { tx: 0 };
  return {
    calls,
    rpc: {
      // newest first, like getSignaturesForAddress; stops at `until`
      signatures: async (_w: string, until: string | null) => {
        const newest = [...chain].reverse();
        const i = until ? newest.findIndex((s) => s.signature === until) : -1;
        return (i >= 0 ? newest.slice(0, i) : newest).map((s) => ({ signature: s.signature, err: null }));
      },
      transaction: async (sig: string) => {
        calls.tx++;
        return chain.find((s) => s.signature === sig)!.tx as never;
      },
    },
  };
}

describe("walletFlows (F3)", () => {
  it("indexes once, serves the cache for 30 s, then fetches only new signatures", async () => {
    const kv = new MemoryKv();
    const chain = [
      { signature: "s1", tx: { m: "A", d: -10 } },
      { signature: "s2", tx: { m: "A", d: 4 } },
    ];
    const f = fakeRpc(chain);
    expect((await walletFlows("w", { kv, rpc: f.rpc, now: 0 })).map((x) => x.signature)).toEqual(["s1", "s2"]);
    expect(f.calls.tx).toBe(2);

    chain.push({ signature: "s3", tx: { m: "B", d: -5 } });
    expect(await walletFlows("w", { kv, rpc: f.rpc, now: 10_000 })).toHaveLength(2); // cached
    expect(f.calls.tx).toBe(2);

    const later = await walletFlows("w", { kv, rpc: f.rpc, now: 40_000 });
    expect(later.map((x) => x.signature)).toEqual(["s1", "s2", "s3"]);
    expect(f.calls.tx).toBe(3);
    expect(await walletFlows("w", { kv, rpc: f.rpc, now: 40_000, markets: new Set(["B"]) })).toHaveLength(1);
  });

  it("a failed transaction fetch is retried, not skipped", async () => {
    const kv = new MemoryKv();
    const chain = [
      { signature: "s1", tx: { m: "A", d: -1 } },
      { signature: "s2", tx: { m: "A", d: -2 } },
    ];
    const f = fakeRpc(chain);
    let fail = true;
    const flaky = { ...f.rpc, transaction: async (sig: string) => (sig === "s2" && fail ? undefined : f.rpc.transaction(sig)) };
    expect((await walletFlows("w", { kv, rpc: flaky, now: 0 })).map((x) => x.signature)).toEqual(["s1"]);
    fail = false;
    expect((await walletFlows("w", { kv, rpc: flaky, now: 1 })).map((x) => x.signature)).toEqual(["s1", "s2"]);
  });

  it("keeps old flows when the RPC fails", async () => {
    const kv = new MemoryKv();
    const f = fakeRpc([{ signature: "s1", tx: { m: "A", d: -1 } }]);
    await walletFlows("w", { kv, rpc: f.rpc, now: 0 });
    const broken = { signatures: () => Promise.reject(new Error("429")), transaction: f.rpc.transaction };
    expect(await walletFlows("w", { kv, rpc: broken, now: 60_000 })).toHaveLength(1);
  });
});

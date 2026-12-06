import { describe, expect, it } from "vitest";
import { ALLOWED_METHODS, checkRpcBody, shouldFailOver } from "@/lib/rpcProxy";

const call = (method: string, id = 1) => ({ jsonrpc: "2.0", id, method, params: [] });

describe("checkRpcBody", () => {
  it("allows the reads, sends and simulations the app makes", () => {
    for (const m of ["getAccountInfo", "getMultipleAccounts", "getLatestBlockhash", "sendTransaction", "simulateTransaction", "getSignatureStatuses", "getBalance", "getTokenAccountBalance", "getBlockHeight"]) {
      expect(ALLOWED_METHODS.has(m)).toBe(true);
      expect(checkRpcBody(call(m))).toEqual({ ok: true, methods: [m] });
    }
  });

  it("refuses heavy or unneeded methods", () => {
    for (const m of ["getProgramAccounts", "getSignaturesForAddress", "getTransaction", "requestAirdrop", "getBlock"]) {
      const r = checkRpcBody(call(m));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toContain(m);
    }
  });

  it("accepts small batches and checks every entry", () => {
    expect(checkRpcBody([call("getBalance", 1), call("getAccountInfo", 2)])).toEqual({ ok: true, methods: ["getBalance", "getAccountInfo"] });
    expect(checkRpcBody([call("getBalance", 1), call("getProgramAccounts", 2)]).ok).toBe(false);
    expect(checkRpcBody(Array.from({ length: 21 }, (_, i) => call("getBalance", i))).ok).toBe(false);
    expect(checkRpcBody([]).ok).toBe(false);
  });

  it("refuses malformed bodies", () => {
    expect(checkRpcBody(null).ok).toBe(false);
    expect(checkRpcBody({ jsonrpc: "2.0", id: 1 }).ok).toBe(false);
    expect(checkRpcBody("getBalance").ok).toBe(false);
  });
});

describe("shouldFailOver", () => {
  it("moves to the next RPC on rate limits and server errors only", () => {
    expect(shouldFailOver(429)).toBe(true);
    expect(shouldFailOver(503)).toBe(true);
    expect(shouldFailOver(200)).toBe(false);
    expect(shouldFailOver(400)).toBe(false);
  });
});

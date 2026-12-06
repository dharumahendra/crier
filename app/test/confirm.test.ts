import { describe, expect, it } from "vitest";
import { confirmSignature } from "@/lib/confirm";

type Status = { confirmationStatus?: string; err: unknown } | null;

function fakeConn(statuses: Status[], heights: number[] = [100]) {
  let s = 0;
  let h = 0;
  return {
    calls: 0,
    getSignatureStatuses: async () => ({ value: [statuses[Math.min(s++, statuses.length - 1)]] }),
    getBlockHeight: async () => heights[Math.min(h++, heights.length - 1)],
  };
}
const fast = { pollMs: 1, sleep: async () => {} };

describe("confirmSignature", () => {
  it("returns once the transaction is confirmed", async () => {
    const c = fakeConn([null, { confirmationStatus: "processed", err: null }, { confirmationStatus: "confirmed", err: null }]);
    await expect(confirmSignature(c, "sig", 200, fast)).resolves.toEqual({ err: null });
  });

  it("accepts finalized and reports an on-chain error", async () => {
    await expect(confirmSignature(fakeConn([{ confirmationStatus: "finalized", err: null }]), "s", 200, fast)).resolves.toEqual({ err: null });
    const err = { InstructionError: [0, { Custom: 6001 }] };
    await expect(confirmSignature(fakeConn([{ confirmationStatus: "confirmed", err }]), "s", 200, fast)).resolves.toEqual({ err });
  });

  it("keeps polling through RPC errors", async () => {
    let n = 0;
    const c = {
      getSignatureStatuses: async () => {
        if (n++ < 2) throw new Error("429");
        return { value: [{ confirmationStatus: "confirmed", err: null }] };
      },
      getBlockHeight: async () => 100,
    };
    await expect(confirmSignature(c, "s", 200, fast)).resolves.toEqual({ err: null });
  });

  it("gives up once the blockhash has expired and the tx never landed", async () => {
    const c = fakeConn([null], [150, 201]);
    await expect(confirmSignature(c, "sig", 200, { ...fast, heightEvery: 1 })).rejects.toThrow(/expired/);
  });
});

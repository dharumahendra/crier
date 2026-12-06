import { describe, expect, it } from "vitest";
import { claimAll, DRIP_WALLET, refillWallets } from "../src/refill";

describe("refillWallets", () => {
  it("defaults to the drip wallet and the keeper", () => {
    expect(refillWallets(undefined, "K")).toEqual([DRIP_WALLET, "K"]);
  });
  it("parses and dedupes an explicit list; empty disables", () => {
    expect(refillWallets(" A, B ,A,", "K")).toEqual(["A", "B"]);
    expect(refillWallets("", "K")).toEqual([]);
  });
});

describe("claimAll", () => {
  it("reports each wallet and survives refusals and network errors", async () => {
    const r = await claimAll(["A", "B", "C"], async (w) => {
      if (w === "A") return { status: 200, body: { signature: "sig" } };
      if (w === "B") return { status: 429, body: { error: "daily cap" } };
      throw new Error("offline");
    });
    expect(r).toEqual([
      { wallet: "A", ok: true, status: 200, detail: "sig" },
      { wallet: "B", ok: false, status: 429, detail: "daily cap" },
      { wallet: "C", ok: false, status: 0, detail: "Error: offline" },
    ]);
  });
});

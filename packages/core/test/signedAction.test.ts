import { Keypair } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { actionMessage, signDetachedBase58, stableJson, verifySignedAction, type SignedAction } from "../src/signedAction";

const kp = Keypair.generate();
const wallet = kp.publicKey.toBase58();
const NOW = 1_800_000_000;

async function signed(over: Partial<SignedAction> = {}, payload: unknown = { caller: "ABC" }): Promise<SignedAction> {
  const base = { action: "follow", wallet, payload, ts: NOW, nonce: "n1", ...over };
  return { ...base, signature: signDetachedBase58(await actionMessage(base), kp.secretKey) };
}

describe("stableJson", () => {
  it("sorts keys at every level", () => {
    expect(stableJson({ b: 1, a: { d: [2, { y: 1, x: 2 }], c: null } })).toBe('{"a":{"c":null,"d":[2,{"x":2,"y":1}]},"b":1}');
  });
});

describe("actionMessage", () => {
  it("is human readable and names the action, wallet and time", async () => {
    const m = await actionMessage({ action: "follow", wallet, payload: { caller: "ABC" }, ts: NOW, nonce: "n1" });
    expect(m).toContain("Crier (Solana devnet)");
    expect(m).toContain("Action: follow");
    expect(m).toContain(`Wallet: ${wallet}`);
    expect(m).toMatch(/Payload: [0-9a-f]{64}/);
    expect(m).toContain("Nonce: n1");
  });
});

describe("verifySignedAction", () => {
  it("accepts a fresh signature over the same payload", async () => {
    expect(await verifySignedAction(await signed(), "follow", NOW + 10)).toEqual({ ok: true });
  });

  it("rejects another action, a changed payload, a wrong signer and old or future times", async () => {
    const s = await signed();
    expect(await verifySignedAction(s, "unfollow", NOW)).toMatchObject({ ok: false });
    expect(await verifySignedAction({ ...s, payload: { caller: "XYZ" } }, "follow", NOW)).toMatchObject({ ok: false, error: "Bad signature." });
    expect(await verifySignedAction({ ...s, wallet: Keypair.generate().publicKey.toBase58() }, "follow", NOW)).toMatchObject({ ok: false });
    expect(await verifySignedAction(s, "follow", NOW + 301)).toMatchObject({ ok: false, error: "Signature expired. Try again." });
    expect(await verifySignedAction(s, "follow", NOW - 61)).toMatchObject({ ok: false });
  });

  it("rejects malformed input", async () => {
    expect(await verifySignedAction({ ...(await signed()), signature: "not-base58!" }, "follow", NOW)).toMatchObject({ ok: false });
    expect(await verifySignedAction({ ...(await signed()), wallet: "nope" }, "follow", NOW)).toMatchObject({ ok: false });
    expect(await verifySignedAction({ ...(await signed()), nonce: "" }, "follow", NOW)).toMatchObject({ ok: false });
  });
});

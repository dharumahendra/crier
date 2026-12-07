import { Keypair } from "@solana/web3.js";
import { describe, expect, it, vi } from "vitest";
import { signDetachedBase58 } from "@crier/core";
import { MemoryKv } from "../src/lib/server/kv";
import { signAction } from "../src/lib/signed";

vi.mock("server-only", () => ({}));
const { checkSigned } = await import("../src/lib/server/signed");

const kp = Keypair.generate();
const wallet = { publicKey: kp.publicKey, signMessage: async (m: string) => signDetachedBase58(m, kp.secretKey) };

describe("checkSigned", () => {
  it("accepts once, then refuses the replay", async () => {
    const kv = new MemoryKv();
    const s = await signAction(wallet, "follow", { caller: "X" });
    expect(await checkSigned(kv, s, "follow")).toEqual({ ok: true, wallet: kp.publicKey.toBase58(), payload: { caller: "X" } });
    expect(await checkSigned(kv, s, "follow")).toMatchObject({ ok: false, status: 409 });
  });

  it("refuses a different action and a tampered payload", async () => {
    const kv = new MemoryKv();
    const s = await signAction(wallet, "follow", { caller: "X" });
    expect(await checkSigned(kv, s, "take")).toMatchObject({ ok: false, status: 401 });
    expect(await checkSigned(kv, { ...s, payload: { caller: "Y" } }, "follow")).toMatchObject({ ok: false, status: 401 });
    expect(await checkSigned(kv, null, "follow")).toMatchObject({ ok: false, status: 400 });
  });

  it("rate limits per wallet per hour", async () => {
    const kv = new MemoryKv();
    for (let i = 0; i < 2; i++) expect((await checkSigned(kv, await signAction(wallet, "take", { i }), "take", { perHour: 2 })).ok).toBe(true);
    expect(await checkSigned(kv, await signAction(wallet, "take", { i: 3 }), "take", { perHour: 2 })).toMatchObject({ ok: false, status: 429 });
  });
});

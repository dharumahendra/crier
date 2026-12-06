import { AccountLayout } from "@solana/spl-token";
import { Keypair, PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { tokenAmount, toUsdc } from "../src/trade";

function tokenAccount(amount: bigint): Buffer {
  const b = Buffer.alloc(AccountLayout.span);
  AccountLayout.encode(
    {
      mint: Keypair.generate().publicKey,
      owner: Keypair.generate().publicKey,
      amount,
      delegateOption: 0,
      delegate: PublicKey.default,
      state: 1,
      isNativeOption: 0,
      isNative: 0n,
      delegatedAmount: 0n,
      closeAuthorityOption: 0,
      closeAuthority: PublicKey.default,
    },
    b,
  );
  return b;
}

describe("tokenAmount", () => {
  it("reads the amount", () => {
    expect(tokenAmount(tokenAccount(22_889_035n))).toBe(22_889_035n);
  });
  it("null for missing or short data", () => {
    expect(tokenAmount(null)).toBeNull();
    expect(tokenAmount(Buffer.alloc(10))).toBeNull();
  });
  it("toUsdc", () => {
    expect(toUsdc(1_500_000n)).toBe(1.5);
  });
});

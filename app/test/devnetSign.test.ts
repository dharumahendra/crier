import { describe, expect, it } from "vitest";
import { Keypair, SystemProgram, Transaction } from "@solana/web3.js";
import { signOnDevnet } from "@/wallet/devnetSign";

const me = Keypair.generate();
const tx = () =>
  new Transaction({ feePayer: me.publicKey, blockhash: "11111111111111111111111111111111", lastValidBlockHeight: 1 }).add(
    SystemProgram.transfer({ fromPubkey: me.publicKey, toPubkey: me.publicKey, lamports: 1 }),
  );

function fakeAdapter(chains: string[], seen: unknown[]) {
  const account = { address: me.publicKey.toBase58(), chains, features: ["solana:signTransaction"] };
  return {
    publicKey: me.publicKey,
    wallet: {
      accounts: [account],
      features: {
        "solana:signTransaction": {
          signTransaction: async (...inputs: { chain?: string; transaction: Uint8Array }[]) => {
            seen.push(...inputs);
            return inputs.map((i) => {
              const t = Transaction.from(i.transaction);
              t.partialSign(me);
              return { signedTransaction: t.serialize() };
            });
          },
        },
      },
    },
  };
}

describe("signOnDevnet", () => {
  it("asks the wallet to sign for solana:devnet, so it does not simulate on mainnet", async () => {
    const seen: { chain?: string }[] = [];
    const signed = await signOnDevnet(fakeAdapter(["solana:mainnet", "solana:devnet"], seen), tx());
    expect(seen).toHaveLength(1);
    expect(seen[0].chain).toBe("solana:devnet");
    expect(signed?.signatures[0].signature).not.toBeNull();
  });

  it("returns null when the wallet does not list devnet for the account (caller falls back)", async () => {
    const seen: unknown[] = [];
    expect(await signOnDevnet(fakeAdapter(["solana:mainnet"], seen), tx())).toBeNull();
    expect(seen).toHaveLength(0);
  });

  it("returns null for adapters that are not Wallet Standard", async () => {
    expect(await signOnDevnet({ publicKey: me.publicKey }, tx())).toBeNull();
  });
});

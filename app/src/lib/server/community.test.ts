import { describe, expect, it } from "vitest";
import { Keypair } from "@solana/web3.js";
import { MemoryKv } from "@crier/core";
import { communityStats } from "./community";
import { setFollow } from "./follow";

const pk = () => Keypair.generate().publicKey;

describe("communityStats", () => {
  it("sums follows, Telegram links, vaults and locked stakes", async () => {
    const kv = new MemoryKv();
    await setFollow(kv, "w1", "c1", true);
    await setFollow(kv, "w2", "c1", true);
    await setFollow(kv, "w1", "c2", true);
    await setFollow(kv, "w1", "c2", false);
    await kv.sadd("tg:wallets", "w1");
    const vault = (active: boolean, executed: number) => ({
      address: pk(), follower: pk(), caller: pk(), amountPerCall: 1n, maxOpen: 1, open: 0, fade: false, active, executed,
    });
    const s = await communityStats({
      kv,
      callers: ["c1", "c2", "c3"],
      vaults: [vault(true, 3), vault(false, 1)],
      stakes: [{ call: pk(), caller: pk(), amount: 2_500_000n, createdTs: 0 }],
    });
    expect(s).toEqual({
      follows: 2,
      followedCallers: 1,
      telegramWallets: 1,
      copyVaults: 2,
      copyActive: 1,
      copiesExecuted: 4,
      stakesOpen: 1,
      stakedUsdc: 2.5,
    });
  });
});

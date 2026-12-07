import { fetchCopyVaults, fetchStakes, toUsdc, type CopyVaultAccount, type StakeAccount } from "@crier/core";
import { cached } from "./cache";
import { getSnapshot, withRpc } from "./chain";
import { followerCounts } from "./follow";
import { getKv, type KvStore } from "./kv";

export interface CommunityDto {
  follows: number;
  followedCallers: number;
  telegramWallets: number;
  copyVaults: number;
  copyActive: number;
  copiesExecuted: number;
  /** Stakes still locked (settled ones close their account). */
  stakesOpen: number;
  stakedUsdc: number;
}

/** Pure: totals from the KV sets and the program accounts. */
export async function communityStats(deps: {
  kv: KvStore;
  callers: string[];
  vaults: CopyVaultAccount[];
  stakes: StakeAccount[];
}): Promise<CommunityDto> {
  const counts = await followerCounts(deps.kv, deps.callers);
  const per = Object.values(counts);
  return {
    follows: per.reduce((a, b) => a + b, 0),
    followedCallers: per.filter((n) => n > 0).length,
    telegramWallets: await deps.kv.scard("tg:wallets"),
    copyVaults: deps.vaults.length,
    copyActive: deps.vaults.filter((v) => v.active).length,
    copiesExecuted: deps.vaults.reduce((a, v) => a + v.executed, 0),
    stakesOpen: deps.stakes.length,
    stakedUsdc: deps.stakes.reduce((a, s) => a + toUsdc(s.amount), 0),
  };
}

/** Social and G2 traction for /stats. Cached 60 s. */
export function getCommunity(): Promise<CommunityDto> {
  return cached("community", 60_000, async () => {
    const snap = await getSnapshot();
    const [vaults, stakes] = await Promise.all([
      withRpc((c) => fetchCopyVaults(c, {})).catch(() => [] as CopyVaultAccount[]),
      withRpc((c) => fetchStakes(c)).catch(() => [] as StakeAccount[]),
    ]);
    return communityStats({ kv: getKv(), callers: Object.keys(snap.callers), vaults, stakes });
  });
}

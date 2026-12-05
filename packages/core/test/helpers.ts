import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface AccountFixture {
  pubkey: string;
  owner: string;
  lamports: number;
  data: Buffer;
}

/** Snapshots of real devnet accounts from the T1.8 smoke run (test/fixtures). */
export function devnetFixture(name: "call" | "profile" | "config" | "market"): AccountFixture {
  const j = JSON.parse(readFileSync(join(__dirname, "fixtures", `devnet_${name}.json`), "utf8"));
  return { ...j, data: Buffer.from(j.data, "base64") };
}

export const SMOKE = {
  caller: "XS7sdfdGy4qQAxwY1XDoUX9Ru3ZCZWY4Ezf97YW3W9B",
  call: "DXPCXGAbpcBEq74pUCSqYhhHUUeZKiey2v2A3kS7r6Aj",
  market: "CtG9eNBZF7seT4uGxiPSC6oyAwY51TKcFi7GmEEQivWL",
  marketId: 104786756914078n,
  endTs: 1796487692,
  targetCents: 5397n,
};

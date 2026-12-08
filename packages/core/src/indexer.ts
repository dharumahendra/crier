import { PublicKey, type Connection } from "@solana/web3.js";
import bs58 from "bs58";
import { ACCOUNT_DISCRIMINATOR, decodeCall, decodeCallerProfile, decodeConfig, type CallAccount, type CallerProfileAccount, type ConfigAccount } from "./accounts";
import { CRIER_PROGRAM_ID } from "./constants";
import { callerProfilePda, configPda } from "./pda";
import { decodeMarket, type MarketState } from "./quote";
import { toCallView, type CallView } from "./views";

export interface CallerRecord {
  caller: string;
  callsTotal: number;
  callsWon: number;
  callsLost: number;
  callsAdminResolved: number;
  openCalls: number;
  feesWithdrawn: string;
  winRate: number | null;
}

export function toCallerRecord(p: CallerProfileAccount): CallerRecord {
  return {
    caller: p.caller.toBase58(),
    callsTotal: p.callsTotal,
    callsWon: p.callsWon,
    callsLost: p.callsLost,
    callsAdminResolved: p.callsAdminResolved,
    openCalls: p.openCalls,
    feesWithdrawn: p.feesWithdrawn.toString(),
    winRate: p.winRate,
  };
}

async function getMultiple(connection: Connection, keys: PublicKey[]) {
  const out = [];
  for (let i = 0; i < keys.length; i += 100) {
    out.push(...(await connection.getMultipleAccountsInfo(keys.slice(i, i + 100))));
  }
  return out;
}

export async function fetchConfig(connection: Connection): Promise<ConfigAccount> {
  const info = await connection.getAccountInfo(configPda());
  if (!info) throw new Error("Crier config not initialised");
  return decodeConfig(info.data);
}

/** One call by address (for calls newer than the cached snapshot). */
export async function fetchCallView(
  connection: Connection,
  address: PublicKey,
  now = Math.floor(Date.now() / 1000),
): Promise<{ call: CallView; caller: CallerRecord | null } | null> {
  const info = await connection.getAccountInfo(address);
  if (!info || !info.owner.equals(CRIER_PROGRAM_ID)) return null;
  const call = decodeCall(info.data);
  const [config, marketInfo, profileInfo] = await Promise.all([
    fetchConfig(connection),
    connection.getAccountInfo(call.pmMarket),
    connection.getAccountInfo(callerProfilePda(call.caller)),
  ]);
  return {
    call: toCallView(address.toBase58(), call, marketInfo ? decodeMarket(marketInfo.data) : null, now, config.voidAfter, config.exactOnly),
    caller: profileInfo ? toCallerRecord(decodeCallerProfile(profileInfo.data)) : null,
  };
}

export interface Snapshot {
  now: number;
  calls: CallView[];
  callers: Record<string, CallerRecord>;
  raw: { calls: Map<string, CallAccount>; markets: Map<string, MarketState> };
}

/** Every Crier call with its market and caller record: the chain is the index. */
export async function fetchSnapshot(connection: Connection, now = Math.floor(Date.now() / 1000)): Promise<Snapshot> {
  const [config, accounts] = await Promise.all([
    fetchConfig(connection),
    connection.getProgramAccounts(CRIER_PROGRAM_ID, {
      filters: [{ memcmp: { offset: 0, bytes: bs58.encode(Buffer.from(ACCOUNT_DISCRIMINATOR.call)) } }],
    }),
  ]);
  const calls = new Map<string, CallAccount>();
  for (const a of accounts) calls.set(a.pubkey.toBase58(), decodeCall(a.account.data));

  const marketKeys = [...calls.values()].map((c) => c.pmMarket);
  const callerKeys = [...new Set([...calls.values()].map((c) => c.caller.toBase58()))].map((c) => new PublicKey(c));
  const [marketInfos, profileInfos] = await Promise.all([
    getMultiple(connection, marketKeys),
    getMultiple(connection, callerKeys.map((c) => callerProfilePda(c))),
  ]);
  const markets = new Map<string, MarketState>();
  marketKeys.forEach((k, i) => {
    const info = marketInfos[i];
    if (info) markets.set(k.toBase58(), decodeMarket(info.data));
  });
  const callers: Record<string, CallerRecord> = {};
  callerKeys.forEach((k, i) => {
    const info = profileInfos[i];
    if (info) callers[k.toBase58()] = toCallerRecord(decodeCallerProfile(info.data));
  });

  const views = [...calls.entries()].map(([addr, c]) =>
    toCallView(addr, c, markets.get(c.pmMarket.toBase58()) ?? null, now, config.voidAfter, config.exactOnly),
  );
  return { now, calls: views, callers, raw: { calls, markets } };
}

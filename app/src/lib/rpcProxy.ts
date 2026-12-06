/**
 * Rules for /api/rpc, the browser's devnet RPC. The keyed provider stays on the
 * server; only the methods the app needs pass, so the key cannot be used for
 * heavy scans (getProgramAccounts, history) or airdrops.
 */
export const ALLOWED_METHODS = new Set([
  "getAccountInfo",
  "getMultipleAccounts",
  "getBalance",
  "getTokenAccountBalance",
  "getLatestBlockhash",
  "isBlockhashValid",
  "getBlockHeight",
  "getSlot",
  "getEpochInfo",
  "getSignatureStatuses",
  "sendTransaction",
  "simulateTransaction",
  "getMinimumBalanceForRentExemption",
  "getFeeForMessage",
  "getRecentPrioritizationFees",
  "getVersion",
  "getGenesisHash",
]);

export const MAX_BATCH = 20;

type Check = { ok: true; methods: string[] } | { ok: false; error: string };

export function checkRpcBody(body: unknown): Check {
  const list = Array.isArray(body) ? body : [body];
  if (list.length === 0 || list.length > MAX_BATCH) return { ok: false, error: `batch must hold 1 to ${MAX_BATCH} requests` };
  const methods: string[] = [];
  for (const r of list) {
    if (!r || typeof r !== "object" || typeof (r as { method?: unknown }).method !== "string") {
      return { ok: false, error: "not a JSON-RPC request" };
    }
    const m = (r as { method: string }).method;
    if (!ALLOWED_METHODS.has(m)) return { ok: false, error: `method not allowed: ${m}` };
    methods.push(m);
  }
  return { ok: true, methods };
}

/** Try the next RPC when this one is rate limited or down. */
export const shouldFailOver = (status: number) => status === 429 || status >= 500;

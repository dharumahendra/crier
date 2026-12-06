import { NextResponse, type NextRequest } from "next/server";
import { RPC_URLS } from "@/lib/server/chain";
import { clientIp } from "@/lib/server/limits";
import { checkRpcBody, shouldFailOver } from "@/lib/rpcProxy";

export const dynamic = "force-dynamic";

/**
 * The browser's devnet JSON-RPC. Forwards allowlisted methods to the keyed RPC
 * and fails over to keyless devnet RPCs on 429 / 5xx / network errors, so
 * visitors behind one shared mobile IP are not rate limited by the public RPC.
 */

// Soft per-IP ceiling per server instance; generous because mobile carriers share IPs.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 1500;
const hits = new Map<string, { n: number; t: number }>();

function allow(ip: string, now = Date.now()) {
  const h = hits.get(ip);
  if (!h || now - h.t > WINDOW_MS) {
    hits.set(ip, { n: 1, t: now });
    if (hits.size > 10_000) hits.clear();
    return true;
  }
  return ++h.n <= MAX_PER_WINDOW;
}

const rpcError = (id: unknown, message: string, status: number) =>
  NextResponse.json({ jsonrpc: "2.0", id: id ?? null, error: { code: -32601, message } }, { status });

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > 256 * 1024) return rpcError(null, "request too large", 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return rpcError(null, "invalid JSON", 400);
  }
  const id = Array.isArray(body) ? null : (body as { id?: unknown } | null)?.id;
  const check = checkRpcBody(body);
  if (!check.ok) return rpcError(id, check.error, 400);
  if (!allow(clientIp(req.headers))) return rpcError(id, "rate limited", 429);

  let last = "no RPC reachable";
  for (const url of RPC_URLS) {
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: raw,
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      if (shouldFailOver(r.status)) {
        last = `upstream ${r.status}`;
        continue;
      }
      return new NextResponse(await r.text(), { status: r.status, headers: { "content-type": "application/json" } });
    } catch (e) {
      last = (e as Error).name === "TimeoutError" ? "upstream timeout" : "upstream unreachable";
    }
  }
  return rpcError(id, last, 502);
}

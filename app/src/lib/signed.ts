import { actionMessage, type SignedAction } from "@crier/core";

/** F2: sign an off-chain action with the active wallet (the instant wallet signs silently). */
export async function signAction(
  wallet: { publicKey: { toBase58(): string } | null; signMessage(m: string): Promise<string> },
  action: string,
  payload: unknown,
): Promise<SignedAction> {
  if (!wallet.publicKey) throw new Error("Wallet is still loading.");
  const base = {
    action,
    wallet: wallet.publicKey.toBase58(),
    payload,
    ts: Math.floor(Date.now() / 1000),
    nonce: globalThis.crypto.randomUUID(),
  };
  return { ...base, signature: await wallet.signMessage(await actionMessage(base)) };
}

/** POST a signed action as JSON; throws the server's error text. */
export async function postSigned<T = unknown>(url: string, signed: SignedAction): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(signed) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
  return j as T;
}

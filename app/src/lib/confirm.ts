/** The two RPC reads confirmation needs (works over plain HTTP, no WebSocket). */
export interface ConfirmConnection {
  getSignatureStatuses(sigs: string[]): Promise<{ value: ({ confirmationStatus?: string; err: unknown } | null)[] }>;
  getBlockHeight(commitment?: "confirmed"): Promise<number>;
}

/**
 * Poll the signature until it is confirmed, or until the blockhash it was signed
 * with has expired and it never landed. RPC errors (e.g. 429) are retried.
 */
export async function confirmSignature(
  conn: ConfirmConnection,
  signature: string,
  lastValidBlockHeight: number,
  opts: { pollMs?: number; heightEvery?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<{ err: unknown }> {
  const pollMs = opts.pollMs ?? 500;
  const heightEvery = opts.heightEvery ?? 6;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  for (let i = 0; ; i++) {
    try {
      const s = (await conn.getSignatureStatuses([signature])).value[0];
      if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) return { err: s.err ?? null };
      if (i % heightEvery === heightEvery - 1 && (await conn.getBlockHeight("confirmed")) > lastValidBlockHeight) {
        // One last look: it may have landed in the final slots.
        const again = (await conn.getSignatureStatuses([signature])).value[0];
        if (again?.confirmationStatus === "confirmed" || again?.confirmationStatus === "finalized") return { err: again.err ?? null };
        throw new Error("Transaction expired before it was confirmed. Try again.");
      }
    } catch (e) {
      if ((e as Error).message.startsWith("Transaction expired")) throw e;
    }
    await sleep(pollMs);
  }
}

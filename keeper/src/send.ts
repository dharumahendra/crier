import bs58 from "bs58";
import { type Connection, type Keypair, Transaction, type TransactionInstruction } from "@solana/web3.js";

export type SendConn = Pick<Connection, "getLatestBlockhash" | "sendRawTransaction" | "getSignatureStatuses" | "getBlockHeight">;

export interface SendResult {
  status: "ok" | "rejected" | "failed-onchain" | "expired" | "unsent";
  sig?: string;
  /** One line per failed RPC call, with simulation logs when present. */
  attempts: string[];
}

const describe = (e: unknown) => [String(e), ...((e as { logs?: string[] }).logs ?? [])].join("\n");
const isRejection = (e: unknown) => /Simulation failed|custom program error|AnchorError|InstructionError/i.test(describe(e));

/**
 * Sign once, send the same bytes (falling back to the next RPC only if sending
 * fails), then poll the signature on every RPC. A landed transaction is never
 * rebuilt, so a flaky confirmation cannot turn a success into a second attempt.
 */
export async function sendOnce(
  conns: SendConn[],
  ixs: TransactionInstruction[],
  payer: Keypair,
  opts: { sleep?: (ms: number) => Promise<void>; pollMs?: number } = {},
): Promise<SendResult> {
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const attempts: string[] = [];

  let bh: { blockhash: string; lastValidBlockHeight: number } | null = null;
  for (const c of conns) {
    try {
      bh = await c.getLatestBlockhash("confirmed");
      break;
    } catch (e) {
      attempts.push(`blockhash: ${describe(e)}`);
    }
  }
  if (!bh) return { status: "unsent", attempts };

  const tx = new Transaction({ feePayer: payer.publicKey, ...bh }).add(...ixs);
  tx.sign(payer);
  const raw = tx.serialize();
  const sig = bs58.encode(tx.signature!);

  let sent = false;
  for (const c of conns) {
    try {
      // Preflight on: a lost race (TC-K03) fails in simulation and costs nothing.
      await c.sendRawTransaction(raw, { maxRetries: 3 });
      sent = true;
      break;
    } catch (e) {
      attempts.push(`send: ${describe(e)}`);
      if (/already been processed/i.test(describe(e))) {
        sent = true;
        break;
      }
      if (isRejection(e)) return { status: "rejected", sig, attempts };
    }
  }
  if (!sent) return { status: "unsent", sig, attempts };

  for (;;) {
    for (const c of conns) {
      try {
        const v = (await c.getSignatureStatuses([sig])).value[0];
        if (v && (v.confirmationStatus === "confirmed" || v.confirmationStatus === "finalized")) {
          return v.err ? { status: "failed-onchain", sig, attempts: [...attempts, JSON.stringify(v.err)] } : { status: "ok", sig, attempts };
        }
        break;
      } catch (e) {
        attempts.push(`status: ${describe(e)}`);
      }
    }
    let height = 0;
    for (const c of conns) {
      try {
        height = await c.getBlockHeight("confirmed");
        break;
      } catch (e) {
        attempts.push(`height: ${describe(e)}`);
      }
    }
    if (height > bh.lastValidBlockHeight) return { status: "expired", sig, attempts };
    await sleep(opts.pollMs ?? 1500);
  }
}

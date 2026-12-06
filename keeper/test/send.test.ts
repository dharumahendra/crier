import { describe, expect, it } from "vitest";
import { Keypair, SystemProgram } from "@solana/web3.js";
import { sendOnce, type SendConn } from "../src/send";

const payer = Keypair.generate();
const ix = SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: payer.publicKey, lamports: 1 });
const BH = { blockhash: "11111111111111111111111111111111", lastValidBlockHeight: 100 };
const noSleep = async () => {};

/** A fake RPC: records what it was sent, and reports statuses from a shared ledger. */
function fakeConn(
  ledger: Map<string, null | object>,
  opts: { sendThrows?: Error; landFirst?: boolean; statusThrows?: boolean; height?: () => number } = {},
): SendConn & { sent: string[] } {
  const sent: string[] = [];
  return {
    sent,
    getLatestBlockhash: async () => BH,
    sendRawTransaction: async (raw: Buffer) => {
      const sig = Buffer.from(raw).toString("base64").slice(0, 12);
      sent.push(sig);
      if (opts.landFirst) ledger.set("landed", null);
      if (opts.sendThrows) throw opts.sendThrows;
      ledger.set("landed", null);
      return "sig";
    },
    getSignatureStatuses: async () => {
      if (opts.statusThrows) throw new Error("ws closed");
      return { value: [ledger.has("landed") ? { confirmationStatus: "confirmed", err: ledger.get("landed") } : null] };
    },
    getBlockHeight: async () => (opts.height ? opts.height() : 10),
  } as never;
}

describe("sendOnce", () => {
  it("confirms on the first RPC", async () => {
    const ledger = new Map();
    const a = fakeConn(ledger);
    const r = await sendOnce([a], [ix], payer, { sleep: noSleep });
    expect(r.status).toBe("ok");
    expect(a.sent).toHaveLength(1);
  });

  it("a landed tx is not rebuilt when status checks fail on the first RPC (the resolve_already bug)", async () => {
    const ledger = new Map();
    const a = fakeConn(ledger, { statusThrows: true });
    const b = fakeConn(ledger);
    const r = await sendOnce([a, b], [ix], payer, { sleep: noSleep });
    expect(r.status).toBe("ok");
    expect(a.sent.length + b.sent.length).toBe(1);
  });

  it("re-sends the same signed bytes to the next RPC when sending fails", async () => {
    const ledger = new Map();
    const a = fakeConn(ledger, { sendThrows: new Error("fetch failed") });
    const b = fakeConn(ledger);
    const r = await sendOnce([a, b], [ix], payer, { sleep: noSleep });
    expect(r.status).toBe("ok");
    expect(b.sent[0]).toBe(a.sent[0]);
    expect(r.attempts[0]).toMatch(/fetch failed/);
  });

  it("reports a preflight rejection with its logs", async () => {
    const ledger = new Map();
    const err = Object.assign(new Error("Simulation failed"), { logs: ["Program log: AnchorError ... AlreadyResolved"] });
    const a = fakeConn(ledger, { sendThrows: err });
    const r = await sendOnce([a], [ix], payer, { sleep: noSleep });
    expect(r.status).toBe("rejected");
    expect(r.attempts.join("\n")).toMatch(/AlreadyResolved/);
  });

  it("returns failed-onchain with the error", async () => {
    const ledger = new Map();
    const a = fakeConn(ledger);
    a.sendRawTransaction = async () => {
      ledger.set("landed", { InstructionError: [1, { Custom: 6001 }] });
      return "sig";
    };
    const r = await sendOnce([a], [ix], payer, { sleep: noSleep });
    expect(r.status).toBe("failed-onchain");
  });

  it("gives up once the blockhash expires", async () => {
    const ledger = new Map();
    let h = 90;
    const a = fakeConn(ledger, { sendThrows: undefined, height: () => (h += 20) });
    a.sendRawTransaction = async () => "sig"; // never lands
    const r = await sendOnce([a], [ix], payer, { sleep: noSleep });
    expect(r.status).toBe("expired");
  });
});

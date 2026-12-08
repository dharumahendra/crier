import { describe, expect, it } from "vitest";
import { Keypair } from "@solana/web3.js";
import { MemoryKv, type CallView } from "@crier/core";
import { diffSnapshots, ENDING_SECS } from "../src/events";
import { recipientsFor, K } from "../src/recipients";
import { messageFor } from "../src/messages";
import { handleCommand } from "../src/bot";

const NOW = 1_800_000_000;
const call = (address: string, over: Partial<CallView> = {}): CallView =>
  ({ address, market: `m-${address}`, caller: "CALLER", phase: "live", outcome: "pending", endTs: NOW + 3600, headline: "SOL above $60.00", yesPrice: 0.42, ...over }) as CallView;

describe("diffSnapshots", () => {
  it("sends nothing on the first run", () => {
    const r = diffSnapshots(null, [call("a"), call("b", { phase: "resolved", outcome: "yes" })], NOW);
    expect(r.events).toEqual([]);
    expect(r.state.known).toEqual(["a", "b"]);
    expect(r.state.resolved).toEqual(["b"]);
  });

  it("emits created, ending and resolved once each", () => {
    let { state } = diffSnapshots(null, [call("a")], NOW);
    let r = diffSnapshots(state, [call("a"), call("n")], NOW);
    expect(r.events.map((e) => `${e.type}:${e.call.address}`)).toEqual(["call_created:n"]);
    state = r.state;

    const soon = NOW + 3600 - ENDING_SECS + 1;
    r = diffSnapshots(state, [call("a"), call("n")], soon);
    expect(r.events.map((e) => e.type)).toEqual(["call_ending", "call_ending"]);
    r = diffSnapshots(r.state, [call("a"), call("n")], soon + 5);
    expect(r.events).toEqual([]);

    r = diffSnapshots(r.state, [call("a", { phase: "resolved", outcome: "no" }), call("n")], NOW + 4000);
    expect(r.events.map((e) => `${e.type}:${e.call.address}`)).toEqual(["call_resolved:a"]);
    r = diffSnapshots(r.state, [call("n")], NOW + 4100);
    expect(r.state.known).toEqual(["n"]); // pruned
  });
});

describe("recipientsFor", () => {
  async function setup() {
    const kv = new MemoryKv();
    for (const [w, chat] of [["FOL", "1"], ["HOLD", "2"], ["NOBODY", "3"]]) {
      await kv.sadd(K.linked, w);
      await kv.setStr(K.chatOf(w), chat);
    }
    await kv.sadd(K.followersOf("CALLER"), "FOL");
    const holdings = async () => new Map([["HOLD", { yes: 3, no: 0 }]]);
    return { kv, holdings };
  }

  it("created → followers; ending → holders and followers; resolved → holders; never twice", async () => {
    const { kv, holdings } = await setup();
    const who = async (type: "call_created" | "call_ending" | "call_resolved") =>
      (await recipientsFor(kv, { type, call: call("x") }, holdings)).map((r) => r.wallet).sort();
    expect(await who("call_created")).toEqual(["FOL"]);
    expect(await who("call_ending")).toEqual(["FOL", "HOLD"]);
    expect(await who("call_resolved")).toEqual(["HOLD"]);
    expect(await who("call_resolved")).toEqual([]);
  });
});

describe("messageFor", () => {
  it("tells a winner how much to claim", () => {
    const c = call("x", { phase: "resolved", outcome: "yes" });
    expect(messageFor({ type: "call_resolved", call: c }, "https://s", { holding: { yes: 12.5, no: 0 } })).toContain("You won 12.50 mUSDC. Claim it: https://s/me");
    expect(messageFor({ type: "call_resolved", call: c }, "https://s", { holding: { yes: 0, no: 4 } })).toContain("missed");
    expect(messageFor({ type: "call_created", call: call("x") }, "https://s", {})).toContain("42% YES");
  });
});

describe("handleCommand", () => {
  it("links with a one-time code, follows, lists and stops", async () => {
    const kv = new MemoryKv();
    const wallet = Keypair.generate().publicKey.toBase58();
    const caller = Keypair.generate().publicKey.toBase58();
    expect(await handleCommand(kv, "c1", "/follow " + caller)).toContain("Link your wallet first");
    await kv.setStr(K.linkCode("abc"), wallet, 600);
    expect(await handleCommand(kv, "c1", "/start abc")).toContain("Linked to");
    expect(await handleCommand(kv, "c2", "/start abc")).toContain("expired");
    expect(await kv.smembers(K.linked)).toEqual([wallet]);
    expect(await handleCommand(kv, "c1", `/follow ${caller}`)).toContain("Following");
    expect(await kv.smembers(K.followersOf(caller))).toEqual([wallet]);
    expect(await handleCommand(kv, "c1", "/list")).toContain("You follow 1");
    expect(await handleCommand(kv, "c1", "/follow nope")).toContain("Usage");
    expect(await handleCommand(kv, "c1", "/stop")).toContain("Stopped");
    expect(await kv.smembers(K.linked)).toEqual([]);
    expect(await kv.getStr(K.chatOf(wallet))).toBeNull();
  });

  it("puts a chat on the mainnet waitlist from the Mainnet popup deep link", async () => {
    const kv = new MemoryKv();
    expect(await handleCommand(kv, "c9", "/start mainnet")).toContain("mainnet opens");
    expect(await kv.smembers(K.mainnetWaitlist)).toEqual(["c9"]);
    expect(await handleCommand(kv, "c9", "/start mainnet")).toContain("already on the list");
  });
});

import { describe, expect, it } from "vitest";
import { Keypair } from "@solana/web3.js";
import { MemoryKv, type CallView } from "@crier/core";
import { diffSnapshots, ENDING_SECS } from "../src/events";
import { recipientsFor, K } from "../src/recipients";
import { messageFor } from "../src/messages";
import { handleCallback, handleCommand } from "../src/bot";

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

  it("skips a chat muted for 24 hours", async () => {
    const { kv, holdings } = await setup();
    await kv.setStr(K.muted("2"), "1", 86_400);
    const r = await recipientsFor(kv, { type: "call_ending", call: call("y") }, holdings);
    expect(r.map((x) => x.wallet)).toEqual(["FOL"]);
  });
});

describe("messageFor", () => {
  const c = call("x", { phase: "resolved", outcome: "yes", endTs: 1_796_745_600 }); // Dec 8 2026, 16:00 UTC
  it("settled RIGHT: what the side pays, with Claim now and Open call", () => {
    const m = messageFor({ type: "call_resolved", call: c }, "https://s", { holding: { yes: 120, no: 0 } });
    expect(m.text).toContain("<b>Settled: SOL above $60.00 by Dec 8 — RIGHT</b>");
    expect(m.text).toContain("Your ↑ Back 120 pays 120.00 mUSDC.");
    expect(m.buttons).toEqual([[{ text: "Claim now", url: "https://s/me" }, { text: "Open call", url: "https://s/c/x" }]]);
  });
  it("settled WRONG: settled at 0, with Open call", () => {
    const m = messageFor({ type: "call_resolved", call: c }, "https://s", { holding: { yes: 0, no: 10 } });
    expect(m.text).toContain("— WRONG</b>");
    expect(m.text).toContain("Your ↓ Fade 10 settled at 0.");
    expect(m.buttons).toEqual([[{ text: "Open call", url: "https://s/c/x" }]]);
  });
  it("new call keeps its odds and escapes HTML", () => {
    const m = messageFor({ type: "call_created", call: call("x", { headline: "SOL <b>" }) }, "https://s", {});
    expect(m.text).toContain("42% YES");
    expect(m.text).toContain("SOL &lt;b&gt;");
  });
});
describe("handleCommand", () => {
  it("links with a one-time code, follows, lists and stops", async () => {
    const kv = new MemoryKv();
    const wallet = Keypair.generate().publicKey.toBase58();
    const caller = Keypair.generate().publicKey.toBase58();
    expect((await handleCommand(kv, "c1", "/follow " + caller)).text).toContain("Link your wallet first");
    await kv.setStr(K.linkCode("abc"), wallet, 600);
    const linked = await handleCommand(kv, "c1", "/start abc");
    expect(linked.text).toContain("<b>Linked to");
    expect(linked.text).toContain("Devnet only — mUSDC has no real value.");
    expect(linked.buttons).toEqual([[{ text: "Mute 24h", data: "mute" }, { text: "Unlink", data: "unlink" }]]);
    expect((await handleCommand(kv, "c2", "/start abc")).text).toContain("expired");
    expect(await kv.smembers(K.linked)).toEqual([wallet]);
    expect((await handleCommand(kv, "c1", `/follow ${caller}`)).text).toContain("Following");
    expect(await kv.smembers(K.followersOf(caller))).toEqual([wallet]);
    expect((await handleCommand(kv, "c1", "/list")).text).toContain("You follow 1");
    expect((await handleCommand(kv, "c1", "/follow nope")).text).toContain("Usage");
    expect((await handleCommand(kv, "c1", "/stop")).text).toContain("Stopped");
    expect(await kv.smembers(K.linked)).toEqual([]);
    expect(await kv.getStr(K.chatOf(wallet))).toBeNull();
  });

  it("Mute 24h and Unlink buttons", async () => {
    const kv = new MemoryKv();
    const wallet = Keypair.generate().publicKey.toBase58();
    await kv.setStr(K.linkCode("q"), wallet, 600);
    await handleCommand(kv, "c3", "/start q");
    expect(await handleCallback(kv, "c3", "mute")).toContain("Muted for 24 hours");
    expect(await kv.getStr(K.muted("c3"))).toBe("1");
    expect(await handleCallback(kv, "c3", "unlink")).toContain("Unlinked");
    expect(await kv.smembers(K.linked)).toEqual([]);
  });

  it("puts a chat on the mainnet waitlist from the Mainnet popup deep link", async () => {
    const kv = new MemoryKv();
    expect((await handleCommand(kv, "c9", "/start mainnet")).text).toContain("mainnet opens");
    expect(await kv.smembers(K.mainnetWaitlist)).toEqual(["c9"]);
    expect((await handleCommand(kv, "c9", "/start mainnet")).text).toContain("already on the list");
  });
});

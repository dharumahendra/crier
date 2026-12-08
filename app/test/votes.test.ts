import { describe, expect, it } from "vitest";
import { MemoryKv } from "../src/lib/server/kv";
import { castVote, voteCounts } from "../src/lib/server/votes";

describe("take votes", () => {
  it("counts one vote per wallet, switching sides moves it, voting the same again clears it", async () => {
    const kv = new MemoryKv();
    expect(await castVote(kv, { call: "C", id: "t1", wallet: "A", author: "Z", vote: "agree" })).toBe("agree");
    expect(await castVote(kv, { call: "C", id: "t1", wallet: "B", author: "Z", vote: "agree" })).toBe("agree");
    expect(await castVote(kv, { call: "C", id: "t1", wallet: "D", author: "Z", vote: "disagree" })).toBe("disagree");
    expect(await voteCounts(kv, "C", ["t1", "t2"])).toEqual({ t1: { agree: 2, disagree: 1 }, t2: { agree: 0, disagree: 0 } });
    // A switches: agree → disagree.
    await castVote(kv, { call: "C", id: "t1", wallet: "A", author: "Z", vote: "disagree" });
    expect((await voteCounts(kv, "C", ["t1"])).t1).toEqual({ agree: 1, disagree: 2 });
    // B votes agree again: toggles off.
    expect(await castVote(kv, { call: "C", id: "t1", wallet: "B", author: "Z", vote: "agree" })).toBe("none");
    expect((await voteCounts(kv, "C", ["t1"])).t1).toEqual({ agree: 0, disagree: 2 });
  });

  it("refuses a vote on your own take", async () => {
    const kv = new MemoryKv();
    expect(await castVote(kv, { call: "C", id: "t1", wallet: "Z", author: "Z", vote: "agree" })).toBe("own");
  });
});

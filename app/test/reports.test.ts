import { describe, expect, it } from "vitest";
import { MemoryKv } from "../src/lib/server/kv";
import { countReport, REPORTS_TO_HIDE } from "../src/lib/server/reports";

describe("countReport", () => {
  it("hides a take after REPORTS_TO_HIDE distinct wallets, each counted once", async () => {
    const kv = new MemoryKv();
    expect(REPORTS_TO_HIDE).toBe(3);
    expect(await countReport(kv, { call: "C", id: "t1", reporter: "A", author: "Z" })).toBe("counted");
    expect(await countReport(kv, { call: "C", id: "t1", reporter: "A", author: "Z" })).toBe("duplicate");
    expect(await countReport(kv, { call: "C", id: "t1", reporter: "B", author: "Z" })).toBe("counted");
    expect(await kv.smembers("takes:hidden:C")).toEqual([]);
    expect(await countReport(kv, { call: "C", id: "t1", reporter: "D", author: "Z" })).toBe("hidden");
    expect(await kv.smembers("takes:hidden:C")).toEqual(["t1"]);
  });

  it("ignores a report of your own take", async () => {
    const kv = new MemoryKv();
    expect(await countReport(kv, { call: "C", id: "t2", reporter: "Z", author: "Z" })).toBe("own");
  });
});

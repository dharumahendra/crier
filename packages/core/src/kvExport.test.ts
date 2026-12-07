import { describe, expect, it } from "vitest";
import { exportKv, restoreKv, type RedisCmd } from "./kvExport";

/** Tiny in-memory Redis covering the commands export/restore use. */
function fakeRedis(seed: Record<string, string | string[] | Set<string> | Map<string, number>> = {}) {
  const db = new Map<string, unknown>(Object.entries(seed));
  const ttl = new Map<string, number>();
  const cmd: RedisCmd = async (op, ...a) => {
    const k = String(a[0]);
    switch (op) {
      case "SCAN": {
        // two pages to exercise the cursor loop
        const keys = [...db.keys()];
        return a[0] === "0" ? ["7", keys.slice(0, 2)] : ["0", keys.slice(2)];
      }
      case "TYPE": {
        const v = db.get(k);
        return v instanceof Set ? "set" : v instanceof Map ? "zset" : Array.isArray(v) ? "list" : v === undefined ? "none" : "string";
      }
      case "TTL":
        return ttl.get(k) ?? -1;
      case "GET":
        return db.get(k);
      case "SMEMBERS":
        return [...(db.get(k) as Set<string>)];
      case "LRANGE":
        return db.get(k);
      case "ZRANGE":
        return [...(db.get(k) as Map<string, number>)].flatMap(([m, s]) => [m, String(s)]);
      case "EXISTS":
        return db.has(k) ? 1 : 0;
      case "SET":
        db.set(k, String(a[1]));
        return "OK";
      case "SADD":
        db.set(k, new Set([...((db.get(k) as Set<string>) ?? []), String(a[1])]));
        return 1;
      case "LPUSH":
        db.set(k, [String(a[1]), ...((db.get(k) as string[]) ?? [])]);
        return 1;
      case "ZADD":
        db.set(k, new Map([...((db.get(k) as Map<string, number>) ?? []), [String(a[2]), Number(a[1])]]));
        return 1;
      case "EXPIRE":
        ttl.set(k, Number(a[1]));
        return 1;
    }
    throw new Error(`unsupported ${op}`);
  };
  return { db, cmd };
}

describe("exportKv / restoreKv", () => {
  it("round-trips social data and skips ephemeral keys", async () => {
    const src = fakeRedis({
      "thesis:c1": "SOL dumps",
      "follow:of:c1": new Set(["w2", "w1"]),
      "takes:c1": ["newest", "older"],
      "season:2026-12-07": "{}",
      "nonce:w1:abc": "1",
      "rl:take:w1": "3",
      "flows:w1": "{}",
      "zs": new Map([["a", 2], ["b", 5]]),
    });
    const dump = await exportKv(src.cmd);
    expect(dump.map((e) => e.key)).toEqual(["follow:of:c1", "season:2026-12-07", "takes:c1", "thesis:c1", "zs"]);
    expect(dump.find((e) => e.key === "follow:of:c1")!.value).toEqual(["w1", "w2"]);

    const dst = fakeRedis({ "thesis:c1": "newer text" });
    const r = await restoreKv(dst.cmd, dump);
    expect(r).toEqual({ restored: 4, skipped: 1 });
    expect(dst.db.get("thesis:c1")).toBe("newer text");
    expect(dst.db.get("takes:c1")).toEqual(["newest", "older"]);
    expect([...(dst.db.get("zs") as Map<string, number>)]).toEqual([["a", 2], ["b", 5]]);
  });
});

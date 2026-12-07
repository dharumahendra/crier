import { describe, expect, it, vi } from "vitest";
import { MemoryKv, UpstashKv, type KvStore } from "../src/lib/server/kv";

/** The same behaviour from the in-memory store and from Upstash (against a tiny fake Redis). */
function fakeUpstash(): KvStore {
  const backing = new MemoryKv();
  const fetchMock = vi.fn(async (_url: string, init: { body: string }) => {
    const [cmd, ...a] = JSON.parse(init.body) as (string | number)[];
    const s = (i: number) => String(a[i]);
    let result: unknown;
    switch (cmd) {
      case "INCRBY": result = await backing.incr(s(0), 3600, Number(a[1])); break;
      case "EXPIRE": result = 1; break;
      case "GET": result = await backing.getStr(s(0)); break;
      case "SET": {
        const nx = a.includes("NX");
        const ex = a.indexOf("EX");
        const ttl = ex >= 0 ? Number(a[ex + 1]) : undefined;
        if (nx) result = (await backing.setNx(s(0), s(1), ttl ?? 0)) ? "OK" : null;
        else { await backing.setStr(s(0), s(1), ttl); result = "OK"; }
        break;
      }
      case "DEL": await backing.del(s(0)); result = 1; break;
      case "SADD": result = await backing.sadd(s(0), s(1)); break;
      case "SREM": result = await backing.srem(s(0), s(1)); break;
      case "SMEMBERS": result = await backing.smembers(s(0)); break;
      case "SISMEMBER": result = (await backing.sismember(s(0), s(1))) ? 1 : 0; break;
      case "SCARD": result = await backing.scard(s(0)); break;
      case "LPUSH": result = await backing.lpush(s(0), s(1)); break;
      case "LRANGE": result = await backing.lrange(s(0), Number(a[1]), Number(a[2])); break;
      case "LTRIM": await backing.ltrim(s(0), Number(a[1]), Number(a[2])); result = "OK"; break;
      case "ZINCRBY": result = String(await backing.zincrby(s(0), Number(a[1]), s(2))); break;
      case "ZREVRANGE": result = (await backing.zrevrange(s(0), Number(a[1]), Number(a[2]))).flatMap(([m, v]) => [m, String(v)]); break;
      default: throw new Error(`unexpected ${cmd}`);
    }
    return new Response(JSON.stringify({ result }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return new UpstashKv("https://x.upstash.io", "t");
}

for (const [name, make] of [
  ["memory", () => new MemoryKv()],
  ["upstash", fakeUpstash],
] as const) {
  describe(`KvStore (${name})`, () => {
    it("counts", async () => {
      const kv = make();
      expect(await kv.incr("c", 60)).toBe(1);
      expect(await kv.incr("c", 60, 4)).toBe(5);
      expect(await kv.get("c")).toBe(5);
      expect(await kv.get("none")).toBe(0);
    });

    it("stores strings, set-if-absent and delete", async () => {
      const kv = make();
      expect(await kv.getStr("s")).toBeNull();
      await kv.setStr("s", "hello");
      expect(await kv.getStr("s")).toBe("hello");
      expect(await kv.setNx("n", "1", 60)).toBe(true);
      expect(await kv.setNx("n", "2", 60)).toBe(false);
      expect(await kv.getStr("n")).toBe("1");
      await kv.del("s");
      expect(await kv.getStr("s")).toBeNull();
    });

    it("keeps sets", async () => {
      const kv = make();
      expect(await kv.sadd("f", "a")).toBe(1);
      expect(await kv.sadd("f", "a")).toBe(0);
      await kv.sadd("f", "b");
      expect((await kv.smembers("f")).sort()).toEqual(["a", "b"]);
      expect(await kv.sismember("f", "b")).toBe(true);
      expect(await kv.scard("f")).toBe(2);
      expect(await kv.srem("f", "a")).toBe(1);
      expect(await kv.smembers("f")).toEqual(["b"]);
      expect(await kv.smembers("none")).toEqual([]);
    });

    it("keeps capped lists, newest first", async () => {
      const kv = make();
      for (const v of ["1", "2", "3", "4"]) await kv.lpush("l", v);
      expect(await kv.lrange("l", 0, -1)).toEqual(["4", "3", "2", "1"]);
      await kv.ltrim("l", 0, 1);
      expect(await kv.lrange("l", 0, -1)).toEqual(["4", "3"]);
    });

    it("ranks sorted sets", async () => {
      const kv = make();
      await kv.zincrby("z", 5, "a");
      await kv.zincrby("z", 2, "b");
      expect(await kv.zincrby("z", 4, "b")).toBe(6);
      expect(await kv.zrevrange("z", 0, -1)).toEqual([["b", 6], ["a", 5]]);
      expect(await kv.zrevrange("z", 0, 0)).toEqual([["b", 6]]);
    });
  });
}

describe("MemoryKv expiry", () => {
  it("expires strings with a ttl", async () => {
    let t = 0;
    const kv = new MemoryKv(() => t);
    await kv.setStr("s", "v", 10);
    t = 9_999;
    expect(await kv.getStr("s")).toBe("v");
    t = 10_000;
    expect(await kv.getStr("s")).toBeNull();
  });
});

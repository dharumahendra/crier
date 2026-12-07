import { describe, expect, it } from "vitest";
import { MemoryKv } from "../src/lib/server/kv";
import { followerCount, followerCounts, following, setFollow } from "../src/lib/server/follow";

describe("follow", () => {
  it("follows and unfollows idempotently, keeping both sets in step", async () => {
    const kv = new MemoryKv();
    expect(await setFollow(kv, "w1", "c1", true)).toEqual({ ok: true });
    expect(await setFollow(kv, "w1", "c1", true)).toEqual({ ok: true });
    await setFollow(kv, "w2", "c1", true);
    expect(await following(kv, "w1")).toEqual(["c1"]);
    expect(await followerCount(kv, "c1")).toBe(2);
    await setFollow(kv, "w1", "c1", false);
    await setFollow(kv, "w1", "c1", false);
    expect(await following(kv, "w1")).toEqual([]);
    expect(await followerCounts(kv, ["c1", "c2"])).toEqual({ c1: 1, c2: 0 });
  });

  it("refuses following yourself", async () => {
    expect(await setFollow(new MemoryKv(), "c1", "c1", true)).toMatchObject({ ok: false });
  });
});

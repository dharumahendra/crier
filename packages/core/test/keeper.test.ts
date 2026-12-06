import { describe, expect, it } from "vitest";
import { resolveDecision } from "../src/keeper";

const call = { endTs: 1000, status: "open" as const };
const DELAY = 75;

describe("resolveDecision", () => {
  it("waits before end_ts", () => {
    expect(resolveDecision(call, { publishTime: 990 }, 995, DELAY)).toBe("wait-end");
  });
  it("waits for the first price at or after end_ts", () => {
    expect(resolveDecision(call, { publishTime: 999 }, 1010, DELAY)).toBe("wait-price");
  });
  it("resolves when the price is inside the window (inclusive edges)", () => {
    expect(resolveDecision(call, { publishTime: 1000 }, 1001, DELAY)).toBe("resolve");
    expect(resolveDecision(call, { publishTime: 1075 }, 1076, DELAY)).toBe("resolve");
  });
  it("reports a missed window", () => {
    expect(resolveDecision(call, { publishTime: 1076 }, 1080, DELAY)).toBe("missed");
  });
  it("ignores calls that are not open", () => {
    expect(resolveDecision({ ...call, status: "resolved" }, { publishTime: 1010 }, 1020, DELAY)).toBe("skip");
  });
});

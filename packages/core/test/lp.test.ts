import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lpHasPending } from "../src/lp";

// Real devnet accounts after resolution (2026-12-06):
// FuJz: the caller already collected through the profile page (E2E settle run).
// 5yqJ: the caller never collected.
const fx = JSON.parse(readFileSync(join(__dirname, "fixtures", "lp_positions.json"), "utf8")) as Record<
  string,
  { market: string; lp: string }
>;
const get = (prefix: string) => {
  const k = Object.keys(fx).find((a) => a.startsWith(prefix))!;
  return { market: Buffer.from(fx[k].market, "base64"), lp: Buffer.from(fx[k].lp, "base64") };
};

describe("lpHasPending", () => {
  it("is false once the LP collected after resolution", () => {
    const { market, lp } = get("FuJz");
    expect(lpHasPending(lp, market)).toBe(false);
  });

  it("is true for an LP that never collected", () => {
    const { market, lp } = get("5yqJ");
    expect(lpHasPending(lp, market)).toBe(true);
  });
});

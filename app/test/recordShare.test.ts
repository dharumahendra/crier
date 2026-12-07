import { describe, expect, it } from "vitest";
import type { CallerScore } from "@crier/core";
import { recordShareText } from "../src/lib/recordShare";

const score = (p: Partial<CallerScore>): CallerScore => ({
  settled: 0,
  won: 0,
  lost: 0,
  hitRate: null,
  edgePts: null,
  contrarian: 0,
  recent: [],
  ...p,
});

describe("recordShareText", () => {
  it("brags with the record once rates are shown", () => {
    expect(recordShareText(score({ settled: 16, won: 12, lost: 4, hitRate: 0.75, edgePts: 18.4 }))).toBe(
      "12–4 on Crier: 75% hit, +18 pts over the market. Every call settled by Pyth on Solana. Fade me if you dare",
    );
  });

  it("drops the edge when it is not positive", () => {
    expect(recordShareText(score({ settled: 3, won: 1, lost: 2, hitRate: 1 / 3, edgePts: -10 }))).toBe(
      "1–2 on Crier: 33% hit. Every call settled by Pyth on Solana. Fade me if you dare",
    );
  });

  it("invites before there is a record", () => {
    expect(recordShareText(score({ settled: 1, won: 1 }))).toBe("My price calls on Crier settle on-chain from Pyth. Back me or fade me");
  });
});

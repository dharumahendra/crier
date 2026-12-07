import { describe, expect, it } from "vitest";
import type { CallView, Trade } from "@crier/core";
import { buildTape, MIN_TAPE_TRADES, tapeAge } from "../src/lib/tape";

const call = { address: "CALL1", market: "M1", headline: "SOL below $50.00" } as CallView;
const trade = (p: Partial<Trade>): Trade => ({
  signature: `sig${Math.random()}`,
  slot: 1,
  blockTime: 1000,
  market: "M1",
  trader: "TRADER1",
  direction: "usdcToYes",
  usdc: 20,
  ...p,
});

describe("buildTape", () => {
  it("labels buys, sells and flips with their side", () => {
    const items = buildTape(
      [
        trade({ direction: "usdcToYes", blockTime: 6 }),
        trade({ direction: "usdcToNo", blockTime: 5 }),
        trade({ direction: "yesToUsdc", blockTime: 4 }),
        trade({ direction: "noToUsdc", blockTime: 3 }),
        trade({ direction: "yesToNo", blockTime: 2 }),
        trade({ direction: "noToYes", blockTime: 1 }),
      ],
      [call],
      new Set(),
    );
    expect(items.map((i) => [i.side, i.verb])).toEqual([
      ["back", "backed"],
      ["fade", "faded"],
      ["back", "sold back"],
      ["fade", "sold fade"],
      ["fade", "flipped to fade"],
      ["back", "flipped to back"],
    ]);
    expect(items[0]).toMatchObject({ call: "CALL1", headline: "SOL below $50.00", usdc: 20, team: false });
  });

  it("drops trades of unknown markets or without a time, newest first, capped", () => {
    const items = buildTape(
      [trade({ market: "OTHER" }), trade({ blockTime: null }), trade({ blockTime: 5 }), trade({ blockTime: 9 })],
      [call],
      new Set(),
      1,
    );
    expect(items).toHaveLength(1);
    expect(items[0].blockTime).toBe(9);
  });

  it("marks team wallets", () => {
    expect(buildTape([trade({ trader: "HOUSE" })], [call], new Set(["HOUSE"]))[0].team).toBe(true);
  });

  it("exports a minimum before the tape shows", () => {
    expect(MIN_TAPE_TRADES).toBe(3);
  });
});

describe("tapeAge", () => {
  it("formats seconds, minutes, hours and days", () => {
    expect(tapeAge(1000, 1012)).toBe("12s");
    expect(tapeAge(1000, 1000 + 125)).toBe("2m");
    expect(tapeAge(1000, 1000 + 3 * 3600)).toBe("3h");
    expect(tapeAge(1000, 1000 + 2 * 86_400)).toBe("2d");
    expect(tapeAge(1000, 990)).toBe("now");
  });
});

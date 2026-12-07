import { describe, expect, it } from "vitest";
import { hashThesis } from "@crier/core";
import { cleanText, MAX_TEXT, sideFromBalance, thesisMatches } from "../src/lib/takes";

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

describe("cleanText", () => {
  it("trims and collapses whitespace", () => {
    expect(cleanText("  ETF   outflows\n\n\nThursday  ")).toEqual({ ok: true, text: "ETF outflows\n\nThursday" });
  });
  it("refuses empty, too long, links and slurs", () => {
    expect(cleanText("   ")).toMatchObject({ ok: false });
    expect(cleanText("x".repeat(MAX_TEXT + 1))).toMatchObject({ ok: false, error: `Keep it under ${MAX_TEXT} characters.` });
    for (const t of ["see https://x.com/a", "www.scam.io now", "join t.me/pump", "discord.gg/abc", "go to bit.ly/x"])
      expect(cleanText(t)).toMatchObject({ ok: false, error: "Links are not allowed." });
    expect(cleanText("you are a retard")).toMatchObject({ ok: false });
  });
  it("allows prices and tickers with dots", () => {
    expect(cleanText("SOL to $52.40 by Friday, BTC 98.5k")).toMatchObject({ ok: true });
  });
});

describe("thesisMatches", () => {
  it("matches the sha256 stored on-chain", async () => {
    const h = hex(await hashThesis("ETF outflows"));
    expect(await thesisMatches("ETF outflows", h)).toBe(true);
    expect(await thesisMatches("ETF inflows", h)).toBe(false);
    expect(await thesisMatches("anything", "0".repeat(64))).toBe(false);
  });
});

describe("sideFromBalance", () => {
  it("labels the bigger side, or none", () => {
    expect(sideFromBalance(40_000_000n, 0n)).toEqual({ side: "back", holding: "40 YES" });
    expect(sideFromBalance(1_000_000n, 2_500_000n)).toEqual({ side: "fade", holding: "2.5 NO" });
    expect(sideFromBalance(0n, 0n)).toEqual({ side: "none", holding: "" });
  });
});

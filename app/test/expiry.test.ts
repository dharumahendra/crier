import { describe, expect, it } from "vitest";
import { nextNyClose, presetEnd } from "../src/components/expiry";

describe("nextNyClose", () => {
  it("same day when before 15:44 ET (EST, UTC-5)", () => {
    const now = Date.UTC(2026, 11, 7, 14, 0) / 1000; // 09:00 ET Mon
    expect(nextNyClose(now)).toBe(Date.UTC(2026, 11, 7, 21, 0) / 1000);
  });
  it("next day when less than 16 minutes remain", () => {
    const now = Date.UTC(2026, 11, 7, 20, 50) / 1000; // 15:50 ET
    expect(nextNyClose(now)).toBe(Date.UTC(2026, 11, 8, 21, 0) / 1000);
  });
  it("handles summer time (EDT, UTC-4)", () => {
    const now = Date.UTC(2026, 6, 1, 12, 0) / 1000;
    expect(nextNyClose(now)).toBe(Date.UTC(2026, 6, 1, 20, 0) / 1000);
  });
  it("presets", () => {
    expect(presetEnd("1h", 1000)).toBe(4600);
    expect(presetEnd("4h", 1000)).toBe(1000 + 14_400);
  });
});

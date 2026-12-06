import { describe, expect, it } from "vitest";
import { ago, compactUsd, etDeadline, hms } from "@/components/format";

describe("format", () => {
  it("hms counts down in hh:mm:ss, then days", () => {
    expect(hms(1000 + 2 * 3600 + 41 * 60 + 9, 1000)).toBe("02:41:09");
    expect(hms(100, 200)).toBe("00:00:00");
    expect(hms(3 * 86_400 + 4 * 3600 + 10 * 60, 0)).toBe("3d 04:10");
  });

  it("etDeadline uses New York time", () => {
    // 2026-12-08 21:00 UTC is 16:00 EST.
    expect(etDeadline(Date.UTC(2026, 11, 8, 21, 0, 0) / 1000)).toBe("Dec 8, 16:00 ET");
  });

  it("ago and compactUsd", () => {
    expect(ago(100, 141)).toBe("41s ago");
    expect(ago(0, 7200)).toBe("2h ago");
    expect(compactUsd(212_400)).toBe("$212k");
    expect(compactUsd(2100)).toBe("$2.1k");
    expect(compactUsd(84.2)).toBe("$84.20");
  });
});

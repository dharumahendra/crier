import { describe, expect, it } from "vitest";
import { archAt, ringGeometry, ringX } from "../src/components/landing/ring";

describe("hero card ring", () => {
  it("rests on the designed arch: short and low in the middle, tall and high at the sides", () => {
    expect(archAt(0.5)).toEqual({ lift: 40, h: 176 });
    expect(archAt(-3.5)).toEqual({ lift: 0, h: 256 });
    const inner = archAt(1.5);
    const outer = archAt(2.5);
    expect(inner.h).toBeGreaterThan(176);
    expect(outer.h).toBeGreaterThan(inner.h);
    expect(outer.lift).toBeLessThan(inner.lift);
  });

  it("is symmetric and grows smoothly between slots", () => {
    for (let u = 0; u <= 4; u += 0.1) expect(archAt(-u)).toEqual(archAt(u));
    let prev = archAt(0).h;
    for (let u = 0.05; u <= 4; u += 0.05) {
      const h = archAt(u).h;
      expect(h).toBeGreaterThanOrEqual(prev);
      expect(h - prev).toBeLessThan(3); // no jumps at 1/20 of a slot
      prev = h;
    }
  });

  it("turning moves every card the same way and wraps the one leaving at the right to the left", () => {
    const s = 200;
    const before = [...Array(8)].map((_, i) => ringX(i, 8, 0, s));
    expect(before).toEqual([-700, -500, -300, -100, 100, 300, 500, 700]);
    // Turn right by 150px (offset decreases when the user drags right).
    const after = [...Array(8)].map((_, i) => ringX(i, 8, -150, s));
    expect(after.slice(0, 7)).toEqual(before.slice(0, 7).map((x) => x + 150));
    expect(after[7]).toBe(-750); // 700 + 150 = 850 is past the ring's end (800), so it re-enters left
    // A full turn shows the same picture again, with no duplicates.
    expect([...Array(8)].map((_, i) => ringX(i, 8, 8 * s, s))).toEqual(before);
    expect(new Set(after).size).toBe(8);
  });

  it("keeps the wrap point off screen at every width", () => {
    for (const vw of [320, 375, 768, 1024, 1280, 1440, 1920, 2560]) {
      const { s, w } = ringGeometry(vw);
      expect(w).toBeGreaterThanOrEqual(164);
      expect(w).toBeLessThanOrEqual(220);
      // A card at the wrap point (±4 slots) must lie entirely outside the screen.
      expect(4 * s - w / 2).toBeGreaterThan(vw / 2);
    }
  });
});

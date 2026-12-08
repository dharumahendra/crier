import { describe, expect, it } from "vitest";
import { copiesAllowed, VAULT_MIN_SOL_DEFAULT } from "../src/floor";

describe("copiesAllowed", () => {
  it("stops copies (which lock keeper rent) when the keeper is low on SOL", () => {
    expect(copiesAllowed(2_000_000_000, 1)).toBe(true);
    expect(copiesAllowed(999_999_999, 1)).toBe(false);
    expect(copiesAllowed(500_000_000, 0.25)).toBe(true);
  });

  it("defaults the floor to 1 SOL and ignores a bad env value", () => {
    expect(VAULT_MIN_SOL_DEFAULT).toBe(1);
    expect(copiesAllowed(900_000_000, Number("abc"))).toBe(false);
  });
});

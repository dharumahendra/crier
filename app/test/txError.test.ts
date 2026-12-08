import { describe, expect, it, vi } from "vitest";
import { friendlyError } from "../src/lib/txError";

describe("friendlyError", () => {
  it("shows the RPC reason of a failed simulation, not just its first line", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const e = new Error("Simulation failed. \nMessage: Transaction simulation failed: Blockhash not found. \nLogs: \n[].");
    expect(friendlyError(e)).toBe("Simulation failed: Blockhash not found.");
  });

  it("maps a Crier program error to its message", () => {
    const e = new Error("x\nError Code: WrongCaller. Error Number: 6030. Error Message: Vault follows a different caller.");
    expect(friendlyError(e)).toBe("Vault follows a different caller.");
  });
});

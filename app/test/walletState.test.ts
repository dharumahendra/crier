import { describe, expect, it } from "vitest";
import { connectErrorText, isConnectError, pendingButtonLabel, resolveSigner, signerLabel } from "@/wallet/state";

describe("resolveSigner", () => {
  const base = { selected: null, selectedReady: false, connected: false, connecting: false };

  it("uses the burner when no wallet is selected", () => {
    expect(resolveSigner(base)).toEqual({ kind: "burner" });
  });

  it("uses the selected wallet once it is connected", () => {
    expect(resolveSigner({ ...base, selected: "MetaMask", selectedReady: true, connected: true })).toEqual({
      kind: "connected",
      name: "MetaMask",
    });
  });

  it("never falls back to the burner while a chosen wallet is connecting", () => {
    expect(resolveSigner({ ...base, selected: "MetaMask", selectedReady: true, connecting: true })).toEqual({
      kind: "pending",
      name: "MetaMask",
      connecting: true,
    });
  });

  it("stays pending when a chosen wallet is installed but not connected", () => {
    expect(resolveSigner({ ...base, selected: "MetaMask", selectedReady: true })).toEqual({
      kind: "pending",
      name: "MetaMask",
      connecting: false,
    });
  });

  it("treats every wallet the same way", () => {
    for (const name of ["Solflare", "Phantom", "Backpack", "MetaMask"]) {
      expect(resolveSigner({ ...base, selected: name, selectedReady: true, connecting: true }).kind).toBe("pending");
      expect(resolveSigner({ ...base, selected: name, selectedReady: true, connected: true }).kind).toBe("connected");
    }
  });

  it("ignores a remembered wallet that is not installed in this browser", () => {
    expect(resolveSigner({ ...base, selected: "Phantom", selectedReady: false })).toEqual({ kind: "burner" });
  });
});

describe("isConnectError", () => {
  it("is true for connection-time wallet errors", () => {
    for (const name of ["WalletConnectionError", "WalletNotReadyError", "WalletAccountError", "WalletWindowClosedError"]) {
      expect(isConnectError({ name })).toBe(true);
    }
  });

  it("is false for signing errors, which the trade flow reports itself", () => {
    expect(isConnectError({ name: "WalletSignTransactionError" })).toBe(false);
    expect(isConnectError({ name: "Error" })).toBe(false);
  });
});

describe("connectErrorText", () => {
  it("says the user cancelled when the wallet reports a rejection", () => {
    expect(connectErrorText("MetaMask", { name: "WalletConnectionError", message: "User rejected the request." })).toBe(
      "MetaMask connection was cancelled. You're on the instant wallet.",
    );
    expect(connectErrorText("MetaMask", { name: "WalletConnectionError", message: "", error: { code: 4001 } })).toBe(
      "MetaMask connection was cancelled. You're on the instant wallet.",
    );
  });

  it("recognises rejection wording from other wallets", () => {
    for (const [wallet, message] of [
      ["Phantom", "User rejected the request."],
      ["Backpack", "Approval Denied"],
      ["Solflare", "User declined the connection"],
      ["Backpack", "Request cancelled"],
    ]) {
      expect(connectErrorText(wallet, { name: "WalletConnectionError", message })).toBe(
        `${wallet} connection was cancelled. You're on the instant wallet.`,
      );
    }
    // the reason may sit only on the wrapped wallet error
    expect(connectErrorText("Phantom", { name: "WalletConnectionError", message: "", error: { message: "User rejected" } })).toBe(
      "Phantom connection was cancelled. You're on the instant wallet.",
    );
  });

  it("asks to unlock a wallet that is not ready", () => {
    expect(connectErrorText("MetaMask", { name: "WalletNotReadyError", message: "" })).toBe(
      "MetaMask isn't ready. Unlock it and try again.",
    );
  });

  it("passes the wallet's reason through otherwise", () => {
    expect(connectErrorText("MetaMask", { name: "WalletAccountError", message: "No Solana account" })).toBe(
      "Couldn't connect MetaMask: No Solana account. You're on the instant wallet.",
    );
    expect(connectErrorText("MetaMask", { name: "WalletConnectionError", message: "" })).toBe(
      "Couldn't connect MetaMask. You're on the instant wallet.",
    );
  });
});

describe("pendingButtonLabel", () => {
  it("replaces the sign button label only while a picked wallet is not connected", () => {
    expect(pendingButtonLabel({ kind: "pending", name: "MetaMask", connecting: true })).toBe("Waiting for MetaMask…");
    expect(pendingButtonLabel({ kind: "pending", name: "MetaMask", connecting: false })).toBe("Connect MetaMask to continue");
    expect(pendingButtonLabel({ kind: "connected", name: "MetaMask" })).toBeNull();
    expect(pendingButtonLabel({ kind: "burner" })).toBeNull();
  });
});

describe("signerLabel", () => {
  it("names who signs the next transaction", () => {
    expect(signerLabel({ kind: "connected", name: "MetaMask" })).toBe("MetaMask signs this. Approve the popup.");
    expect(signerLabel({ kind: "pending", name: "MetaMask", connecting: true })).toBe("Approve the connection in MetaMask…");
    expect(signerLabel({ kind: "pending", name: "MetaMask", connecting: false })).toBe("MetaMask isn't connected yet.");
    expect(signerLabel({ kind: "burner" })).toBe("Trading with the instant wallet in this browser.");
  });
});

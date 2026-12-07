/**
 * Who signs the next transaction. A wallet the visitor picked must never be
 * silently replaced by the burner: while it connects (or after it fails to)
 * the app waits instead of signing with a key the visitor did not choose.
 */
export type Signer =
  | { kind: "connected"; name: string }
  | { kind: "pending"; name: string; connecting: boolean }
  | { kind: "burner" };

export function resolveSigner(s: {
  /** Name of the wallet the visitor picked (wallet-adapter selection), if any. */
  selected: string | null;
  /** The picked wallet is installed/loadable here, so it can connect. */
  selectedReady: boolean;
  connected: boolean;
  connecting: boolean;
}): Signer {
  if (!s.selected || !s.selectedReady) return { kind: "burner" };
  if (s.connected) return { kind: "connected", name: s.selected };
  return { kind: "pending", name: s.selected, connecting: s.connecting };
}

const CONNECT_ERRORS = new Set([
  "WalletConnectionError",
  "WalletNotReadyError",
  "WalletLoadError",
  "WalletAccountError",
  "WalletPublicKeyError",
  "WalletWindowClosedError",
  "WalletWindowBlockedError",
  "WalletTimeoutError",
]);

/** Errors raised while connecting; signing errors are reported by the flow that signs. */
export const isConnectError = (e: { name?: string }) => !!e.name && CONNECT_ERRORS.has(e.name);

interface ErrLike {
  name?: string;
  message?: string;
  error?: unknown;
}

function rejected(e: ErrLike): boolean {
  const inner = e.error as { code?: unknown; message?: unknown } | undefined;
  if (inner?.code === 4001) return true;
  const text = `${e.message ?? ""} ${typeof inner?.message === "string" ? inner.message : ""}`;
  return /reject|denied|declin|cancel/i.test(text);
}

export function connectErrorText(wallet: string, e: ErrLike): string {
  if (rejected(e)) return `${wallet} connection was cancelled. You're on the instant wallet.`;
  if (e.name === "WalletNotReadyError") return `${wallet} isn't ready. Unlock it and try again.`;
  const why = (e.message ?? "").trim().replace(/\.$/, "");
  return why ? `Couldn't connect ${wallet}: ${why}. You're on the instant wallet.` : `Couldn't connect ${wallet}. You're on the instant wallet.`;
}

/** Label for a sign button while the picked wallet is not connected, else null. */
export function pendingButtonLabel(s: Signer): string | null {
  if (s.kind !== "pending") return null;
  return s.connecting ? `Waiting for ${s.name}…` : `Connect ${s.name} to continue`;
}

export function signerLabel(s: Signer): string {
  if (s.kind === "connected") return `${s.name} signs this. Approve the popup.`;
  if (s.kind === "pending") return s.connecting ? `Approve the connection in ${s.name}…` : `${s.name} isn't connected yet.`;
  return "Trading with the instant wallet in this browser.";
}

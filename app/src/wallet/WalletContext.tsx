"use client";
/**
 * One wallet API for the app: a devnet burner by default (no extension, no
 * popups), or a Wallet Standard wallet (Solflare, Phantom, Backpack) once the
 * user connects one. Trades go through `send`, call creation through `relay`.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ConnectionProvider, WalletProvider, useWallet } from "@solana/wallet-adapter-react";
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import { RPC_URL, WS_URL } from "@/lib/env";
import { confirmSignature } from "@/lib/confirm";
import {
  type Balances,
  LOW,
  exportBurner,
  fundWallet,
  waitForBalances,
  getBalances,
  importBurner,
  loadOrCreateBurner,
  resetBurner,
} from "./burner";
import { toast } from "@/components/Toast";
import { WalletReadyState, type Adapter, type WalletError, type WalletName } from "@solana/wallet-adapter-base";
import { connectErrorText, isConnectError, resolveSigner, type Signer } from "./state";
import { signOnDevnet, type AdapterLike } from "./devnetSign";
import bs58 from "bs58";
import { signDetachedBase58 } from "@crier/core";
import { signAction } from "@/lib/signed";

/** "pending": the visitor picked a wallet that is not connected (yet); nothing signs. */
export type WalletKind = Signer["kind"];
export type WalletStatus = "loading" | "funding" | "ready" | "error";

export interface ActiveWallet {
  kind: WalletKind;
  /** Who signs next, with the picked wallet's name. */
  signer: Signer;
  publicKey: PublicKey | null;
  status: WalletStatus;
  error: string | null;
  balances: Balances | null;
  connection: Connection;
  refresh(): Promise<void>;
  /** Sign with the active wallet, pay the fee, send and confirm. */
  send(ixs: TransactionInstruction[], opts?: { onSigned?: () => void }): Promise<string>;
  /** Sign a text message (no transaction); returns the base58 signature. The burner signs without a prompt. */
  signMessage(message: string): Promise<string>;
  /** Relayer presigns (fee payer), then the active wallet signs; returns base64. */
  signForRelay(ixs: TransactionInstruction[], relayer: PublicKey): Promise<string>;
  /** Manual top-up from a button: always asks the faucet and reports the result as a toast. */
  topUp(): Promise<void>;
  /** Pick a wallet from the menu (switching wallets is not reported as a lost connection). */
  selectWallet(name: string): void;
  /** Ask the picked wallet to connect again. */
  retryConnect(): void;
  /** Drop the picked wallet and trade with the burner. */
  switchToInstant(): void;
  burner: {
    exportKey(): string | null;
    importKey(secret: string): void;
    reset(): void;
  };
}

const Ctx = createContext<ActiveWallet | null>(null);

export function useActiveWallet(): ActiveWallet {
  const v = useContext(Ctx);
  if (!v) throw new Error("useActiveWallet outside WalletRoot");
  return v;
}

function Inner({ children }: { children: ReactNode }) {
  const connection = useMemo(() => new Connection(RPC_URL, { commitment: "confirmed", wsEndpoint: WS_URL }), []);
  const adapter = useWallet();
  const [burner, setBurner] = useState<Keypair | null>(null);
  const [balances, setBalances] = useState<Balances | null>(null);
  const [status, setStatus] = useState<WalletStatus>("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setBurner(loadOrCreateBurner()), []);

  const connected = adapter.connected && adapter.publicKey ? adapter.publicKey : null;
  const picked = adapter.wallet;
  const pickedName = picked?.adapter.name ?? null;
  const pickedReady = picked?.readyState === WalletReadyState.Installed || picked?.readyState === WalletReadyState.Loadable;
  const signer = useMemo(
    () => resolveSigner({ selected: pickedName, selectedReady: pickedReady, connected: !!connected, connecting: adapter.connecting }),
    [pickedName, pickedReady, connected, adapter.connecting],
  );
  const kind: WalletKind = signer.kind;
  // Keypair.publicKey returns a new object on every access: key effects on the address string.
  // A picked wallet that is not connected has no address: the burner must not stand in for it.
  const address = kind === "pending" ? null : ((connected ?? burner?.publicKey)?.toBase58() ?? null);
  const publicKey = useMemo(() => (address ? new PublicKey(address) : null), [address]);
  // Async balance/funding work may finish after the user switched wallets (e.g. a wallet
  // app's browser auto-connects while the burner is still being funded). Only the
  // current address may write state, or the UI shows another wallet's funds.
  const current = useRef<string | null>(null);
  current.current = address;
  const isCurrent = (a: string | null) => a !== null && current.current === a;

  const refresh = useCallback(async () => {
    if (!publicKey) return;
    const a = publicKey.toBase58();
    const b = await getBalances(connection, publicKey);
    if (isCurrent(a)) setBalances(b);
  }, [connection, publicKey]);

  const topUp = useCallback(
    async (before: Balances | null, manual = false) => {
      if (!publicKey) return;
      const a = publicKey.toBase58();
      setStatus("funding");
      const r = await fundWallet(publicKey, before, { force: manual });
      if (manual) {
        const got = r.sent.length > 0;
        toast(
          got ? "ok" : "error",
          got
            ? `Test funds sent${r.problems.length ? `. ${r.problems.join(" ")}` : ": 1,000 mUSDC on the way."}`
            : r.problems.join(" ") || "No test funds were sent.",
        );
      }
      const b = r.sent.length ? await waitForBalances(connection, publicKey, before) : before;
      if (!isCurrent(a)) return;
      setBalances(b);
      setError(r.problems.length ? r.problems.join(" ") : null);
      // "ready" whenever balances are known: the panels then say what is missing and
      // offer test funds, instead of a button stuck on "Setting up your walletâ€¦".
      setStatus(b ? "ready" : "error");
    },
    [connection, publicKey],
  );

  // Inside a wallet app's browser the wallet auto-connects a moment after load:
  // give it that moment before funding a burner nobody will use.
  const walletInstalled = adapter.wallets.some((w) => w.readyState === "Installed");

  // Funding waits for a first human gesture: crawlers that run JS (seen on devnet
  // from cloud IPs) would otherwise spend the drip on every page load.
  const [engaged, setEngaged] = useState(false);
  useEffect(() => {
    if (sessionStorage.getItem("crier-engaged")) return setEngaged(true);
    const on = () => {
      sessionStorage.setItem("crier-engaged", "1");
      setEngaged(true);
    };
    const events = ["pointerdown", "touchstart", "keydown", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, on, { once: true, passive: true }));
    // A touch scroll also counts, once load-time scroll restoration is over.
    const t = setTimeout(() => window.addEventListener("scroll", on, { once: true, passive: true }), 1000);
    return () => {
      clearTimeout(t);
      events.forEach((e) => window.removeEventListener(e, on));
      window.removeEventListener("scroll", on);
    };
  }, []);

  // Every wallet with low devnet funds is topped up once the visitor interacts:
  // burners and connected wallets alike (the drip and faucet limit each wallet per day).
  useEffect(() => {
    if (!publicKey) {
      // Waiting on a picked wallet: show no balances and keep every action disabled.
      setStatus("loading");
      setBalances(null);
      setError(null);
      return;
    }
    const a = publicKey.toBase58();
    let cancelled = false;
    (async () => {
      setStatus("loading");
      setBalances(null);
      setError(null);
      if (kind === "burner" && walletInstalled) await new Promise((r) => setTimeout(r, 1500));
      if (cancelled) return;
      let b: Balances | null = null;
      for (let i = 0; i < 3 && !b; i++) {
        b = await getBalances(connection, publicKey).catch(() => null);
        if (!b) await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
      }
      if (cancelled || !isCurrent(a)) return;
      setBalances(b);
      if (!b) {
        setError("Could not reach Solana devnet. Reload the page in a moment.");
        setStatus("error");
      } else if (b.sol < LOW.sol || b.usdc < LOW.usdc) {
        // Stays "loading" until the first tap/click/key; the effect re-runs then.
        if (engaged) await topUp(b);
      } else {
        setStatus("ready");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [connection, publicKey, kind, topUp, walletInstalled, engaged]);

  // Tag the wallet type once per session so /stats can split burner and connected traders.
  useEffect(() => {
    if (!address || status !== "ready") return;
    const k = `crier-kind:${kind}:${address}`;
    if (sessionStorage.getItem(k)) return;
    sessionStorage.setItem(k, "1");
    void (async () => {
      // The instant wallet proves itself with a silent signature; a real wallet is not prompted.
      const body =
        kind === "burner" && burner
          ? await signAction({ publicKey: burner.publicKey, signMessage: async (m) => signDetachedBase58(m, burner.secretKey) }, "wallet-kind", { kind: "burner" })
          : { wallet: address, kind };
      await fetch("/api/wallet-kind", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    })().catch(() => {});
  }, [address, kind, status, burner]);

  // A connected wallet that drops (locked, account switched, extension closed) is
  // deselected by wallet-adapter; say so instead of quietly trading with the burner.
  const lastConnected = useRef<string | null>(null);
  const intentional = useRef(false);
  useEffect(() => {
    if (signer.kind === "connected") {
      lastConnected.current = signer.name;
      intentional.current = false;
      return;
    }
    if (signer.kind !== "burner") return;
    const was = lastConnected.current;
    lastConnected.current = null;
    if (!was) return;
    if (intentional.current) {
      intentional.current = false;
      return;
    }
    toast("error", `${was} disconnected. Trades now use the instant wallet.`);
  }, [signer]);

  const selectWallet = useCallback(
    (name: string) => {
      intentional.current = true;
      adapter.select(name as WalletName);
    },
    [adapter],
  );
  const retryConnect = useCallback(() => {
    adapter.connect().catch(() => {}); // reported through WalletProvider onError
  }, [adapter]);
  const switchToInstant = useCallback(() => {
    intentional.current = true;
    adapter.select(null);
  }, [adapter]);

  const sign = useCallback(
    async (tx: Transaction): Promise<Transaction> => {
      if (signer.kind === "pending") throw new Error(`Connect ${signer.name} first, or switch to the instant wallet.`);
      if (kind === "connected") {
        if (!adapter.signTransaction) throw new Error("This wallet cannot sign transactions.");
        if (adapter.wallet) {
          const onDevnet = await signOnDevnet(adapter.wallet.adapter as unknown as AdapterLike, tx);
          if (onDevnet) return onDevnet;
        }
        return adapter.signTransaction(tx);
      }
      if (!burner) throw new Error("Wallet is still loading.");
      tx.partialSign(burner);
      return tx;
    },
    [signer, kind, adapter, burner],
  );

  const send = useCallback(
    async (ixs: TransactionInstruction[], opts?: { onSigned?: () => void }) => {
      if (!publicKey) throw new Error("Wallet is still loading.");
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
      const tx = new Transaction({ feePayer: publicKey, blockhash, lastValidBlockHeight }).add(...ixs);
      const signed = await sign(tx);
      opts?.onSigned?.();
      const sig = await connection.sendRawTransaction(signed.serialize(), { maxRetries: 3 });
      const res = await confirmSignature(connection, sig, lastValidBlockHeight);
      if (res.err) throw Object.assign(new Error("Transaction failed on-chain."), { signature: sig, txError: res.err });
      return sig;
    },
    [connection, publicKey, sign],
  );

  const signForRelay = useCallback(
    async (ixs: TransactionInstruction[], relayer: PublicKey) => {
      if (!publicKey) throw new Error("Wallet is still loading.");
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
      const unsigned = new Transaction({ feePayer: relayer, blockhash, lastValidBlockHeight }).add(...ixs);
      // The relayer signs first: wallets (Solflare) add a priority fee to an unsigned
      // tx, which the relayer allowlist then rejects. A tx that already carries the
      // relayer's signature is signed as is.
      const pre = await fetch("/api/relay/presign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tx: unsigned.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
        }),
      });
      const body = await pre.json().catch(() => ({}));
      if (!pre.ok || !body.tx) throw new Error(body.error ?? "Call not created. Nothing was charged.");
      const signed = await sign(Transaction.from(Uint8Array.from(atob(body.tx), (c) => c.charCodeAt(0))));
      return signed.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
    },
    [connection, publicKey, sign],
  );

  const signMessage = useCallback(
    async (message: string): Promise<string> => {
      if (signer.kind === "pending") throw new Error(`Connect ${signer.name} first, or switch to the instant wallet.`);
      if (kind === "connected") {
        if (!adapter.signMessage) throw new Error("This wallet cannot sign messages.");
        return bs58.encode(await adapter.signMessage(new TextEncoder().encode(message)));
      }
      if (!burner) throw new Error("Wallet is still loading.");
      return signDetachedBase58(message, burner.secretKey);
    },
    [signer, kind, adapter, burner],
  );

  const value: ActiveWallet = {
    kind,
    signMessage,
    signer,
    publicKey,
    status,
    error,
    balances,
    connection,
    refresh,
    send,
    signForRelay,
    topUp: () => topUp(balances, true),
    selectWallet,
    retryConnect,
    switchToInstant,
    burner: {
      exportKey: exportBurner,
      importKey: (s) => setBurner(importBurner(s)),
      reset: () => setBurner(resetBurner()),
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// Without onError, wallet-adapter only logs a failed connect and deselects the wallet,
// so the visitor kept trading with the burner while believing their wallet was in use.
function onWalletError(error: WalletError, adapter?: Adapter) {
  if (isConnectError(error)) toast("error", connectErrorText(adapter?.name ?? "Your wallet", error));
  else console.error(error, adapter);
}

export function WalletRoot({ children }: { children: ReactNode }) {
  // Empty adapter list: Wallet Standard wallets (Solflare, Phantom, Backpack) are auto-detected.
  return (
    <ConnectionProvider endpoint={RPC_URL} config={{ commitment: "confirmed", wsEndpoint: WS_URL }}>
      <WalletProvider wallets={[]} autoConnect onError={onWalletError}>
        <Inner>{children}</Inner>
      </WalletProvider>
    </ConnectionProvider>
  );
}

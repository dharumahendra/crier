import { Transaction, type PublicKey } from "@solana/web3.js";

const DEVNET = "solana:devnet";
const SIGN = "solana:signTransaction";

interface StdAccount {
  address: string;
  chains: readonly string[];
  features: readonly string[];
}
interface StdSignFeature {
  signTransaction(...inputs: { account: StdAccount; chain?: string; transaction: Uint8Array }[]): Promise<{ signedTransaction: Uint8Array }[]>;
}
/** The parts of a wallet-adapter StandardWalletAdapter this module reads. */
export interface AdapterLike {
  publicKey: PublicKey | null;
  wallet?: { accounts: readonly StdAccount[]; features: Record<string, unknown> };
}

/**
 * wallet-adapter's signTransaction sends no `chain`, so wallets (MetaMask,
 * Solflare) simulate on their own default network, usually mainnet: the payer
 * has no SOL there and Confirm stays disabled. Ask for devnet explicitly.
 * Returns null when the wallet cannot take the devnet hint; the caller then
 * signs through the adapter as before.
 */
export async function signOnDevnet(adapter: AdapterLike, tx: Transaction): Promise<Transaction | null> {
  const std = adapter.wallet;
  const feature = std?.features?.[SIGN] as StdSignFeature | undefined;
  const me = adapter.publicKey?.toBase58();
  const account = std?.accounts.find((a) => a.address === me);
  if (!feature || !account || !account.chains.includes(DEVNET) || !account.features.includes(SIGN)) return null;
  const [out] = await feature.signTransaction({
    account,
    chain: DEVNET,
    transaction: new Uint8Array(tx.serialize({ requireAllSignatures: false, verifySignatures: false })),
  });
  return Transaction.from(out.signedTransaction);
}

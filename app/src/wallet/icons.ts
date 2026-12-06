/** Brand icons we ship for the main wallets; others keep the adapter's own icon. */
const ICONS: Record<string, string> = {
  phantom: "/wallets/phantom.svg",
  solflare: "/wallets/solflare.svg",
  backpack: "/wallets/backpack.png",
};

export function walletIcon(name: string | undefined, fallback?: string | null): string | undefined {
  const key = name?.split(" ")[0].toLowerCase();
  return (key && ICONS[key]) || fallback || undefined;
}

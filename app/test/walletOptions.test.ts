import { describe, expect, it } from "vitest";
import { KNOWN_WALLETS, walletOptions } from "@/wallet/options";

const page = "https://crier-sol.vercel.app/c/ABC?x=1";
const site = "https://crier-sol.vercel.app";

describe("walletOptions", () => {
  it("knows the Solana wallets Crier supports", () => {
    expect(KNOWN_WALLETS.map((w) => w.name)).toEqual(["Solflare", "Phantom", "Backpack", "MetaMask"]);
  });

  it("on desktop with nothing installed: an install link for each", () => {
    const o = walletOptions([], { mobile: false, pageUrl: page, siteUrl: site });
    expect(o.map((x) => [x.name, x.action])).toEqual([
      ["Solflare", "install"],
      ["Phantom", "install"],
      ["Backpack", "install"],
      ["MetaMask", "install"],
    ]);
    expect(o[0].href).toBe("https://solflare.com/download");
  });

  it("puts detected wallets first as connect, including unknown Wallet Standard wallets", () => {
    const o = walletOptions(
      [
        { name: "Phantom", icon: "data:phantom", installed: true },
        { name: "Glow", icon: "data:glow", installed: true },
        { name: "Solflare", icon: "data:solflare", installed: false },
      ],
      { mobile: false, pageUrl: page, siteUrl: site },
    );
    expect(o.map((x) => [x.name, x.action])).toEqual([
      ["Phantom", "connect"],
      ["Glow", "connect"],
      ["Solflare", "install"],
      ["Backpack", "install"],
      ["MetaMask", "install"],
    ]);
    expect(o[0].icon).toBe("data:phantom");
    expect(o[2].icon).toBe("data:solflare");
  });

  it("on a phone: opens this page inside each wallet app; MetaMask is desktop only on devnet", () => {
    const o = walletOptions([], { mobile: true, pageUrl: page, siteUrl: site });
    const enc = encodeURIComponent(page);
    const ref = encodeURIComponent(site);
    expect(o.find((x) => x.name === "Solflare")).toMatchObject({ action: "open-app", href: `https://solflare.com/ul/v1/browse/${enc}?ref=${ref}` });
    expect(o.find((x) => x.name === "Phantom")).toMatchObject({ action: "open-app", href: `https://phantom.app/ul/browse/${enc}?ref=${ref}` });
    expect(o.find((x) => x.name === "Backpack")).toMatchObject({ action: "open-app", href: `https://backpack.app/ul/v1/browse/${enc}?ref=${ref}` });
    expect(o.find((x) => x.name === "MetaMask")).toMatchObject({ action: "desktop-only" });
  });

  it("matches detected names loosely (e.g. 'MetaMask Solana')", () => {
    const o = walletOptions([{ name: "MetaMask Solana", icon: "i", installed: true }], { mobile: false, pageUrl: page, siteUrl: site });
    expect(o.filter((x) => x.name.startsWith("MetaMask")).map((x) => x.action)).toEqual(["connect"]);
  });

  it("names the Android Mobile Wallet Adapter in plain words", () => {
    const o = walletOptions([{ name: "Mobile Wallet Adapter", icon: "i", installed: true }], { mobile: true, pageUrl: page, siteUrl: site });
    expect(o[0]).toMatchObject({ action: "connect", label: "Use a wallet app on this phone" });
    expect(o.find((x) => x.name === "Solflare")?.label).toBe("Solflare");
  });
});
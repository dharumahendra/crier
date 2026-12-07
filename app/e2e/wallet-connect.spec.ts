import { expect, test, type Page } from "@playwright/test";

/**
 * A wallet the visitor picks must never be silently replaced by the burner.
 * A fake Wallet Standard wallet named "MetaMask" stands in for the extension;
 * its connect either rejects (user cancelled) or hangs (popup still open).
 */
async function fakeWallet(page: Page, mode: "reject" | "hang") {
  await page.addInitScript((mode) => {
    const icon =
      "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="orange"/></svg>');
    const wallet = {
      version: "1.0.0",
      name: "MetaMask",
      icon,
      chains: ["solana:devnet", "solana:mainnet"],
      accounts: [],
      features: {
        "standard:connect": {
          version: "1.0.0",
          connect: () =>
            mode === "reject" ? Promise.reject(new Error("User rejected the request.")) : new Promise(() => {}),
        },
        "standard:disconnect": { version: "1.0.0", disconnect: async () => {} },
        "standard:events": { version: "1.0.0", on: () => () => {} },
        "solana:signTransaction": {
          version: "1.0.0",
          supportedTransactionVersions: ["legacy", 0],
          signTransaction: async () => {
            throw new Error("fake wallet never signs");
          },
        },
      },
    };
    const callback = ({ register }: { register: (w: unknown) => void }) => register(wallet);
    window.addEventListener("wallet-standard:app-ready", (e) => callback((e as CustomEvent).detail));
    window.dispatchEvent(new CustomEvent("wallet-standard:register-wallet", { detail: callback }));
  }, mode);
}

async function pickMetaMask(page: Page) {
  await page.goto("/new");
  await page.getByTestId("use-own-wallet").click();
  await expect(page.getByTestId("wallet-menu")).toBeInViewport({ timeout: 10_000 });
  const opt = page.getByTestId("wallet-option-metamask");
  await expect(opt).toHaveAttribute("data-action", "connect");
  await opt.getByRole("button").click();
}

test.describe("picked wallet never falls back silently", () => {
  test.skip(({ isMobile }) => isMobile, "MetaMask Solana is desktop only");

  test("a cancelled connect is reported and the burner is shown again", async ({ page }) => {
    await fakeWallet(page, "reject");
    await pickMetaMask(page);
    await expect(page.getByTestId("toast")).toContainText("MetaMask connection was cancelled");
    await expect(page.getByTestId("wallet-hint")).toBeVisible();
  });

  test("while connecting nothing can be signed, and the visitor can back out", async ({ page }) => {
    await fakeWallet(page, "hang");
    await pickMetaMask(page);
    await expect(page.getByTestId("wallet-pending")).toHaveText("Connecting…");
    await expect(page.getByTestId("wallet-signer")).toHaveAttribute("data-signer", "pending");
    const submit = page.getByTestId("create-submit");
    await expect(submit).toHaveText("Waiting for MetaMask…");
    await expect(submit).toBeDisabled();
    await page.getByTestId("switch-to-instant").click();
    await expect(page.getByTestId("wallet-hint")).toBeVisible();
    await expect(page.getByTestId("toast")).toHaveCount(0);
  });
});

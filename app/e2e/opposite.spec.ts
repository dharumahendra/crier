import { expect, test } from "@playwright/test";
import { engage } from "./helpers";

/**
 * Real devnet: back an open call, then pick Fade. The panel warns that the wallet
 * already holds YES and offers to sell it instead of buying both sides.
 */
test("buying against a held side warns and offers to sell", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one chain run per suite");
  test.setTimeout(5 * 60_000);

  await page.goto("/");
  const href = await page.locator('a[href*="?side=yes"]').first().getAttribute("href", { timeout: 60_000 });
  expect(href, "an open call on the landing page").toBeTruthy();
  await page.goto(href!);
  await engage(page);
  await expect(page.getByTestId("wallet-chip").filter({ visible: true })).toContainText("mUSDC", { timeout: 120_000 });

  // No warning before holding anything.
  await page.getByTestId("side-fade").click();
  await expect(page.getByTestId("opposite-warning")).toHaveCount(0);

  await page.getByTestId("side-back").click();
  await expect(page.getByTestId("trade-submit")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("trade-submit").click();
  await expect(page.getByTestId("trade-notice")).toContainText("Backed", { timeout: 120_000 });
  await expect(page.getByTestId("position")).toContainText("YES", { timeout: 60_000 });
  await expect(page.getByTestId("opposite-warning")).toHaveCount(0);

  await page.getByTestId("side-fade").click();
  await expect(page.getByTestId("opposite-warning")).toContainText("You already hold");
  await expect(page.getByTestId("trade-submit")).toBeEnabled(); // warns, never blocks
  await page.getByTestId("opposite-warning").screenshot({ path: "../target/e2e-opposite-warning.png" });

  await page.getByTestId("opposite-sell").click();
  await expect(page.getByTestId("sell-confirm")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("sell-pct-100")).toHaveAttribute("aria-checked", "true");
  await page.screenshot({ path: "../target/e2e-opposite-sell.png", fullPage: true });

  // Clean up: sell the YES back, the warning goes away.
  await page.getByTestId("sell-confirm").click();
  await expect(page.getByTestId("trade-notice")).toContainText("Sold", { timeout: 120_000 });
  await expect(page.getByTestId("opposite-warning")).toHaveCount(0, { timeout: 60_000 });
});

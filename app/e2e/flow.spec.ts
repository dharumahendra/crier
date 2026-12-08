import { expect, test } from "@playwright/test";
import { engage, closePostPublish } from "./helpers";

/**
 * Real devnet flow: a fresh burner makes a call through the relayer, backs it,
 * then sells. Costs ~0.04 SOL of relayer rent per run.
 */
test.describe.configure({ mode: "serial" });

test("TC-W08 + TC-W05 + TC-W07: create a call, back it, sell", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one chain run per suite");
  test.setTimeout(6 * 60_000);
  page.on("console", (m) => {
    if (m.type() === "error" && !/429|Failed to load resource/.test(m.text())) console.log(`[browser] ${m.text().slice(0, 300)}`);
  });

  // Browser RPC goes through /api/rpc (keyed provider + fallbacks), never straight to the public devnet RPC.
  const direct: string[] = [];
  let proxied = 0;
  page.on("request", (r) => {
    if (/^https:\/\/api\.devnet\.solana\.com/.test(r.url())) direct.push(r.url());
    if (r.url().endsWith("/api/rpc")) proxied++;
  });

  await page.goto("/new");
  await engage(page); // a human gesture starts funding
  await expect(page.getByTestId("wallet-chip").filter({ visible: true })).toContainText("mUSDC", { timeout: 120_000 });
  await expect(page.getByTestId("spot")).toContainText("$", { timeout: 60_000 });

  // TC-W09: an out-of-band target disables publishing with a clear message.
  await page.getByTestId("target").fill("1");
  await expect(page.getByText("within ±50%")).toBeVisible();
  await expect(page.getByTestId("create-submit")).toBeDisabled();

  // A valid call: 2% above spot, settles in 1 hour.
  await page.getByTestId("target").fill("");
  await expect(page.getByTestId("target")).not.toHaveValue("");
  await page.getByRole("radio", { name: "1h", exact: true }).click();
  await expect(page.getByTestId("create-submit")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("create-submit").click();

  await page.waitForURL(/\/c\/\w+/, { timeout: 120_000 });

  await closePostPublish(page);
  await expect(page.getByTestId("call-headline")).toContainText("SOL above");
  console.log(`call page: ${page.url()}`);
  // FR-35: Phoenix mark price next to the Pyth price.
  await expect(page.getByTestId("phoenix-mark")).toContainText("$", { timeout: 60_000 });

  // Back with 5 mUSDC.
  await page.getByTestId("side-back").click();
  await expect(page.getByTestId("trade-submit")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("trade-submit").click();
  await expect(page.getByTestId("trade-notice")).toContainText("Backed", { timeout: 120_000 });
  await expect(page.getByTestId("position")).toContainText("YES", { timeout: 60_000 });
  await page.screenshot({ path: "../target/e2e-call-after-back.png", fullPage: true });

  // UAT-04: sell half, the rest stays; then sell the rest.
  const held = async () => Number((await page.getByTestId("position").locator("strong").first().innerText()).replace(/[^\d.]/g, ""));
  const before = await held();
  await page.getByTestId("sell-yes").click();
  await expect(page.getByTestId("sell-confirm")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("sell-pct-50").click();
  await expect(page.getByTestId("sell-pct-50")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("sell-confirm")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("sell-confirm").click();
  await expect(page.getByTestId("trade-notice")).toContainText("Sold", { timeout: 120_000 });
  await expect.poll(held, { timeout: 60_000 }).toBeLessThan(before * 0.6);
  expect(await held()).toBeGreaterThan(before * 0.4);

  await page.getByTestId("sell-yes").click();
  await expect(page.getByTestId("sell-confirm")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("sell-confirm").click();
  await expect(page.getByTestId("trade-notice")).toContainText("Sold", { timeout: 120_000 });
  await expect(page.getByTestId("position")).toHaveCount(0, { timeout: 60_000 });

  expect(direct).toEqual([]);
  expect(proxied).toBeGreaterThan(5);
});

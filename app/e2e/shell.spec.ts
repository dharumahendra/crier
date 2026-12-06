import { expect, test } from "@playwright/test";

// TC-N05: devnet banner and disclaimer on every page.
for (const path of ["/", "/new", "/stats", "/callers"]) {
  test(`TC-N05 banner + disclaimer on ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByTestId("devnet-banner")).toContainText("devnet");
    await expect(page.getByTestId("disclaimer")).toContainText("not financial advice");
  });
}

// TC-W01: a fresh browser gets a funded burner, balances shown.
test("TC-W01 burner is created and funded", async ({ page }) => {
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") console.log(`[browser ${m.type()}] ${m.text().slice(0, 200)}`);
  });
  const funding: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/drip") || r.url().includes("/api/faucet")) funding.push(r.url());
  });
  await page.goto("/");
  // Bots that only load the page must not spend the drip: nothing is requested before a gesture.
  await page.waitForTimeout(4000);
  expect(funding).toEqual([]);
  await page.keyboard.press("Shift");
  const chip = page.getByTestId("wallet-chip");
  await expect(chip).toContainText("mUSDC", { timeout: 90_000 });
  await expect.poll(() => funding.length, { timeout: 60_000 }).toBeGreaterThan(0);
  const key = await page.evaluate(() => localStorage.getItem("crier-burner"));
  expect(key).toBeTruthy();
  await chip.click();
  await expect(page.getByTestId("wallet-address")).toBeVisible();
  const usdc = Number((await page.getByTestId("wallet-usdc").innerText()).replace(/[^0-9.]/g, ""));
  expect(usdc).toBeGreaterThan(0);
});

test("feed lists calls from devnet", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByTestId("call-row").first()).toBeVisible();
  await page.screenshot({ path: `../target/e2e-home-${info.project.name}.png`, fullPage: true });
});

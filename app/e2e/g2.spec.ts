import { expect, test } from "@playwright/test";
import { engage, closePostPublish } from "./helpers";

// G2 runs against the upgraded devnet program and needs NEXT_PUBLIC_G2=1 on the server.
const HOUSE = process.env.NEXT_PUBLIC_HOUSE_CALLER ?? "6tvCZY9cmf8LcthyNegoi3LfTKF9TDL2Sn5TaMxaoT3b";

// B1 stage 2: the caller locks mUSDC on a fresh call; everyone sees it.
test("G2 caller stakes on their own call", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one chain run per suite");
  test.setTimeout(6 * 60_000);
  await page.goto("/new");
  await engage(page);
  await expect(page.getByTestId("wallet-chip").filter({ visible: true })).toContainText("mUSDC", { timeout: 120_000 });
  await expect(page.getByTestId("spot")).toContainText("$", { timeout: 60_000 });
  await page.getByRole("radio", { name: "1h", exact: true }).click();
  await expect(page.getByTestId("create-submit")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("create-submit").click();
  await page.waitForURL(/\/c\/\w+/, { timeout: 120_000 });
  await closePostPublish(page);

  const box = page.getByTestId("stake-your-call");
  await expect(box).toBeVisible({ timeout: 30_000 });
  await expect(box).toContainText("Window closes in");
  await box.getByRole("radio", { name: "Custom" }).click();
  await box.getByLabel("Stake (mUSDC)").fill("2");
  await page.getByTestId("stake-submit").click();
  await expect(page.getByTestId("stake-notice")).toContainText("Staked 2 mUSDC", { timeout: 120_000 });
  await expect(page.getByTestId("call-stake")).toContainText("Staked 2 mUSDC on it", { timeout: 30_000 });
  await expect(page.getByTestId("conviction")).toContainText("put 2 mUSDC on their own word");
  await expect(box).toContainText("Add to your stake");

  // A visitor (fresh burner) sees the stake but not the box.
  // An empty storage state, so a pre-funded E2E burner (E2E_STORAGE_STATE) does not carry over.
  const other = await page.context().browser()!.newPage({ storageState: { cookies: [], origins: [] } });
  await other.goto(page.url());
  await expect(other.getByTestId("call-stake")).toContainText("Staked 2 mUSDC", { timeout: 60_000 });
  await expect(other.getByTestId("stake-your-call")).toHaveCount(0);
  await other.close();
  await page.screenshot({ path: "../target/e2e-stake.png", fullPage: true });
});

// D2: open a copy vault on the house caller, pause, withdraw and close it.
test("G2 copy vault lifecycle on a caller profile", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one chain run per suite");
  test.setTimeout(6 * 60_000);
  page.on("console", (m) => {
    if (m.type() === "error" && !/429|Failed to load resource/.test(m.text())) console.log(`[browser] ${m.text().slice(0, 600)}`);
  });
  await page.goto(`/u/${HOUSE}`);
  await engage(page);
  await expect(page.getByTestId("wallet-chip").filter({ visible: true })).toContainText("mUSDC", { timeout: 120_000 });

  const panel = page.getByTestId("copy-panel");
  await expect(panel).toContainText("Auto-back every new call.", { timeout: 60_000 });
  // O2 wizard: fund, set the rules, review and start.
  await page.getByTestId("copy-start").click();
  const wiz = page.getByTestId("copy-wizard");
  await wiz.getByRole("radio", { name: "Custom" }).click();
  await wiz.getByLabel("Deposit (mUSDC)").fill("3");
  await wiz.getByRole("button", { name: /Set the rules/ }).click();
  await wiz.getByRole("radio", { name: "Custom" }).click();
  await wiz.getByLabel("Per call (mUSDC)").fill("1");
  await wiz.getByRole("button", { name: /Review/ }).click();
  await expect(wiz).toContainText("first 10 min");
  await page.getByTestId("copy-open").click();
  await expect(page.getByTestId("copy-notice")).toContainText("Copying Crier house: Back 1 mUSDC", { timeout: 120_000 });
  await expect(page.getByTestId("copy-status")).toContainText("Copying: Back 1 mUSDC per call", { timeout: 30_000 });
  await expect(page.getByTestId("copy-idle")).toContainText("3 mUSDC");

  await page.getByTestId("copy-toggle").click();
  await expect(page.getByTestId("copy-status")).toContainText("Paused", { timeout: 120_000 });

  // /me lists the vault.
  await page.goto("/me");
  await expect(page.getByTestId("copy-vaults")).toContainText("Crier house · Back 1 · paused", { timeout: 60_000 });

  await page.goto(`/u/${HOUSE}`);
  await expect(page.getByTestId("copy-withdraw")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("copy-withdraw").click();
  await expect(page.getByTestId("copy-notice")).toContainText("Withdrew 3 mUSDC", { timeout: 120_000 });
  await page.getByTestId("copy-close").click();
  await expect(page.getByTestId("copy-notice")).toContainText("Vault closed", { timeout: 120_000 });
  await expect(panel).toContainText("Auto-back every new call.", { timeout: 30_000 });
});

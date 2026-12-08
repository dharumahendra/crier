import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { engage, closePostPublish } from "./helpers";

/**
 * Settlement on real devnet, in two runs (a call must live at least 15 minutes):
 *   SETTLE_PHASE=open   pnpm e2e e2e/settle.spec.ts   create a short call, Back AND Fade it, save the wallet
 *   SETTLE_PHASE=settle pnpm e2e e2e/settle.spec.ts   after the keeper resolves: claim, withdraw fees, collect LP
 * The burner wallet lives in localStorage, so it is carried between runs as Playwright storage state.
 */
const STATE = "../target/settle-state.json";
const CALL = "../target/settle-call.txt";
const phase = process.env.SETTLE_PHASE;

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one chain run per suite");
  test.skip(!phase, "set SETTLE_PHASE=open|settle");
  page.on("console", (m) => {
    if (m.type() === "error" && !/429|Failed to load resource/.test(m.text())) console.log(`[browser] ${m.text().slice(0, 300)}`);
  });
});

test("open: short call, Back and Fade", async ({ page }) => {
  test.skip(phase !== "open");
  test.setTimeout(6 * 60_000);
  await page.goto("/new");
  await engage(page); // a human gesture starts funding
  await expect(page.getByTestId("wallet-chip").filter({ visible: true })).toContainText("mUSDC", { timeout: 120_000 });
  await expect(page.getByTestId("spot")).toContainText("$", { timeout: 60_000 });

  await page.getByRole("radio", { name: /^Custom/ }).click();
  const local = await page.evaluate(() => {
    const d = new Date(Date.now() + 18 * 60_000);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  });
  await page.getByTestId("custom-expiry").fill(local);
  await expect(page.getByTestId("create-submit")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("create-submit").click();
  await page.waitForURL(/\/c\/\w+/, { timeout: 120_000 });
  await closePostPublish(page);
  const url = new URL(page.url());
  writeFileSync(CALL, url.pathname.split("/")[2]);
  console.log(`call page: ${page.url()} ends ${local} local`);

  await page.getByTestId("side-back").click();
  await expect(page.getByTestId("trade-submit")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("trade-submit").click();
  await expect(page.getByTestId("trade-notice")).toContainText("Backed", { timeout: 120_000 });

  await page.getByTestId("side-fade").click();
  await expect(page.getByTestId("trade-submit")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("trade-submit").click();
  await expect(page.getByTestId("trade-notice")).toContainText("Faded", { timeout: 120_000 });
  await expect(page.getByTestId("position")).toContainText("YES", { timeout: 60_000 });
  await expect(page.getByTestId("position")).toContainText("NO", { timeout: 60_000 });

  await page.context().storageState({ path: STATE });
});

test.describe("settle", () => {
  test.use({ storageState: existsSync(STATE) ? STATE : undefined });

  test("settle: claim, withdraw fees, collect liquidity", async ({ page }) => {
    test.skip(phase !== "settle");
    test.setTimeout(8 * 60_000);
    const call = readFileSync(CALL, "utf8").trim();

    // TC-W10: claim after the keeper resolved the call, by default through Claim all on /me (A1).
    await page.goto(`/c/${call}`);
    await expect(page.getByTestId("wallet-chip").filter({ visible: true })).toContainText("mUSDC", { timeout: 120_000 });
    await expect(page.getByTestId("claim")).toBeVisible({ timeout: 120_000 });
    const before = Number((await page.getByTestId("wallet-usdc").textContent())?.replace(/[^\d.]/g, ""));
    if (process.env.SETTLE_VIA === "call") {
      await page.getByTestId("claim").click();
      await expect(page.getByTestId("trade-notice")).toContainText("Claimed", { timeout: 120_000 });
    } else {
      await page.goto("/me");
      await expect(page.getByTestId("claim-all")).toBeEnabled({ timeout: 120_000 });
      await expect(page.getByTestId("claimable-total")).not.toContainText(/^0\.00/);
      await page.getByTestId("claim-all").click();
      await page.getByTestId("claim-confirm").click();
      await expect(page.getByTestId("claim-sheet")).toContainText(/Claimed \d+ calls?/, { timeout: 180_000 });
      await page.getByRole("button", { name: "Done" }).click();
      await expect(page.getByTestId("claim-all")).toContainText("Nothing to claim", { timeout: 60_000 });
      await page.goto(`/c/${call}`);
      await expect(page.getByTestId("wallet-chip").filter({ visible: true })).toContainText("mUSDC", { timeout: 120_000 });
    }
    await page.screenshot({ path: "../target/e2e-after-claim.png", fullPage: true });

    // TC-W11: the caller withdraws creator fees, then collects leftover liquidity.
    const me = await page.evaluate(() => {
      const raw = localStorage.getItem("crier-burner");
      return raw ? "ok" : null;
    });
    expect(me).toBe("ok");
    await page.getByTestId("wallet-chip").filter({ visible: true }).click();
    await page.getByRole("link", { name: "Your calls and fees" }).click();
    await page.waitForURL(/\/u\/\w+/);
    await expect(page.getByTestId("withdraw")).toBeEnabled({ timeout: 60_000 });
    await page.getByTestId("withdraw").click();
    await expect(page.getByTestId("profile-notice")).toContainText("Withdrew", { timeout: 120_000 });

    await expect(page.getByTestId("lp-collect").first()).toBeVisible({ timeout: 60_000 });
    await page.getByTestId("lp-collect").first().click();
    await expect(page.getByTestId("profile-notice")).toContainText("Collected", { timeout: 120_000 });
    // The position account stays open; the button must still go away once nothing is owed.
    await expect(page.getByTestId("lp-collect")).toHaveCount(0, { timeout: 60_000 });
    await page.screenshot({ path: "../target/e2e-after-collect.png", fullPage: true });

    const after = Number((await page.getByTestId("wallet-usdc").textContent())?.replace(/[^\d.]/g, ""));
    console.log(`mUSDC before claim ${before}, after claim + withdraw + collect ${after}`);
    expect(after).toBeGreaterThan(before);
  });
});

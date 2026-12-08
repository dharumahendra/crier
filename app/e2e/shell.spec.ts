import { expect, test } from "@playwright/test";
import { engage } from "./helpers";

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
  test.skip(!!process.env.E2E_STORAGE_STATE, "a pre-funded burner is already in storage, so no new one is created");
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
  await engage(page); // a human gesture starts funding
  const chip = page.getByTestId("wallet-chip").filter({ visible: true });
  await expect(chip).toContainText("mUSDC", { timeout: 90_000 });
  await expect.poll(() => funding.length, { timeout: 60_000 }).toBeGreaterThan(0);
  const key = await page.evaluate(() => localStorage.getItem("crier-burner"));
  expect(key).toBeTruthy();
  await chip.click();
  await expect(page.getByTestId("wallet-address")).toBeVisible();
  // The chip shows the balance as soon as SOL lands; the mUSDC drip can follow a few seconds later.
  const usdc = async () => Number((await page.getByTestId("wallet-usdc").innerText()).replace(/[^0-9.]/g, ""));
  await expect.poll(usdc, { timeout: 60_000 }).toBeGreaterThan(0);
});

test("feed lists calls from devnet", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByTestId("call-row").first()).toBeVisible();
  await page.screenshot({ path: `../target/e2e-home-${info.project.name}.png`, fullPage: true });
});

// Traction is auditable: every trade listed with an explorer link, and the full list as JSON.
test("stats lists every trade with an origin", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/stats");
  await expect(page.getByTestId("ledger-row").first()).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId("ledger-row").first().getByRole("link").last()).toHaveAttribute("href", /explorer\.solana\.com\/tx\/.+cluster=devnet/);
  const r = await page.request.get("/api/stats/trades");
  expect(r.ok()).toBe(true);
  const j = await r.json();
  expect(j.cluster).toBe("devnet");
  expect(j.trades.length).toBeGreaterThan(0);
  expect(Object.keys(j.totals).sort()).toEqual(["builder", "independent", "self"]);
});
// Wallet choice: the four supported wallets are always offered; without an extension
// desktop gets install links and a phone gets links that reopen the page in the wallet app.
test("wallet menu offers Solflare, Phantom, Backpack and MetaMask", async ({ page }, info) => {
  const call = (await (await page.request.get("/api/snapshot")).json()).calls.find((c: { phase: string }) => c.phase === "live");
  test.skip(!call, "needs a live call");
  await page.goto(`/c/${call.address}`);
  await engage(page); // a human gesture starts funding
  await expect(page.getByTestId("use-own-wallet")).toBeVisible({ timeout: 90_000 });
  await page.getByTestId("use-own-wallet").click();
  await expect(page.getByTestId("wallet-menu")).toBeInViewport({ timeout: 5000 });
  const mobile = info.project.name === "mobile";
  for (const name of ["solflare", "phantom", "backpack"]) {
    const opt = page.getByTestId(`wallet-option-${name}`);
    await expect(opt).toHaveAttribute("data-action", mobile ? "open-app" : "install");
    if (mobile) await expect(opt.getByRole("link")).toHaveAttribute("href", new RegExp(`/ul/(v1/)?browse/${encodeURIComponent("http").slice(0, 4)}`));
  }
  await expect(page.getByTestId("wallet-option-metamask")).toHaveAttribute("data-action", mobile ? "desktop-only" : "install");
  await page.screenshot({ path: `../target/e2e-wallet-menu-${info.project.name}.png` });
});
// The RPC proxy forwards what the app needs and refuses heavy scans.
test("rpc proxy allows reads, refuses getProgramAccounts", async ({ request }) => {
  const ok = await request.post("/api/rpc", { data: { jsonrpc: "2.0", id: 1, method: "getLatestBlockhash", params: [{ commitment: "confirmed" }] } });
  expect(ok.ok()).toBe(true);
  expect((await ok.json()).result.value.blockhash).toBeTruthy();
  const no = await request.post("/api/rpc", { data: { jsonrpc: "2.0", id: 2, method: "getProgramAccounts", params: ["11111111111111111111111111111111"] } });
  expect(no.status()).toBe(400);
  expect((await no.json()).error.message).toContain("getProgramAccounts");
});
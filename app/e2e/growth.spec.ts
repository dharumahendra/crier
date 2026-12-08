import { expect, test } from "@playwright/test";
import { engage, closePostPublish } from "./helpers";

// B5: caller scores on the leaderboard and the profile (read from devnet).
test("B5 leaderboard shows edge and sorts by it", async ({ page, isMobile }) => {
  await page.goto("/callers");
  const board = page.getByTestId("leaderboard");
  await expect(board).toBeVisible();
  if (!isMobile) {
    await expect(board.getByTestId("edge").first()).toHaveText(/^(–|0 pts|[+−]\d+ pts)$/);
    await board.getByRole("link", { name: "Edge" }).click();
    await expect(page).toHaveURL(/sort=edge/);
    await expect(board.getByRole("link", { name: "Edge" })).toHaveClass(/decoration-accent/);
  }
});

test("B5 profile shows score pills", async ({ page }) => {
  await page.goto("/callers");
  await page.getByTestId("caller-name").first().click();
  const pills = page.getByTestId("score-pills");
  await expect(pills).toContainText("Hit rate");
  await expect(pills).toContainText("Edge");
  await expect(pills).toContainText("Contrarian");
});

// A2: the recent-trades feed behind the call pages. The home page no longer shows a tape row.
test("A2 recent trades feed", async ({ page, request }) => {
  const r = await request.get("/api/activity/recent");
  expect(r.ok()).toBeTruthy();
  const tape = await r.json();
  expect(Array.isArray(tape.items)).toBe(true);
  await page.goto("/");
  await expect(page.getByTestId("trade-tape")).toHaveCount(0);
});
test("A2 recent trades on a call page", async ({ page, request }) => {
  const tape = await (await request.get("/api/activity/recent")).json();
  test.skip(tape.items.length === 0, "no recent trades on devnet");
  await page.goto(tape.items[0].call ? `/c/${tape.items[0].call}` : "/");
  await expect(page.getByTestId("recent-trades")).toBeVisible();
  await expect(page.getByTestId("recent-trades").locator("li").first()).toContainText("mUSDC");
});

// A1: a fresh instant wallet has an empty portfolio; after a Back the position shows with its call.
test("A1 portfolio empty, then lists a new position", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one chain run per suite");
  test.setTimeout(5 * 60_000);

  await page.goto("/me");
  await engage(page);
  await expect(page.getByTestId("wallet-chip").filter({ visible: true })).toContainText("mUSDC", { timeout: 120_000 });
  await expect(page.getByTestId("portfolio-empty")).toContainText("No open positions", { timeout: 60_000 });
  await expect(page.getByTestId("claim-all")).toBeDisabled();

  await page.goto("/");
  const href = await page.locator('a[href*="?side=yes"]').first().getAttribute("href", { timeout: 60_000 });
  await page.goto(href!);
  const headline = (await page.getByTestId("call-headline").innerText()).split(" by ")[0];
  await page.getByTestId("side-back").click();
  await expect(page.getByTestId("trade-submit")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("trade-submit").click();
  await expect(page.getByTestId("trade-notice")).toContainText("Backed", { timeout: 120_000 });

  await page.getByTestId("wallet-chip").filter({ visible: true }).click();
  await page.getByTestId("portfolio-link").click();
  await expect(page).toHaveURL(/\/me$/);
  // Page 07: the headline link carries the testid; side, size and value sit in the same list row.
  const row = page.locator("li").filter({ has: page.getByTestId("position-row").filter({ hasText: headline }) });
  await expect(row).toBeVisible({ timeout: 60_000 });
  await expect(row).toContainText("BACK");
  await expect(row).toContainText("≈");
  // A1 stage 2: P&L from the wallet's own swaps (F3 index); a fresh Back is slightly negative after fees.
  await expect(row.getByTestId("position-pnl")).toHaveText(/^[+−]?\d+\.\d\d$/, { timeout: 60_000 });
  await expect(page.getByTestId("pnl-total")).toContainText("mUSDC", { timeout: 60_000 });
  await page.screenshot({ path: "../target/e2e-portfolio.png", fullPage: true });
});

// B4: a call made with a reason shows it (verified against the on-chain hash); the caller posts a take.
test("B4 thesis on a new call, and a take", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one chain run per suite");
  test.setTimeout(6 * 60_000);
  const why = `E2E thesis ${Date.now()}: funding flipped, expecting a squeeze.`;

  await page.goto("/new");
  await engage(page);
  await expect(page.getByTestId("wallet-chip").filter({ visible: true })).toContainText("mUSDC", { timeout: 120_000 });
  await expect(page.getByTestId("spot")).toContainText("$", { timeout: 60_000 });
  await expect(page.getByTestId("target")).not.toHaveValue("");
  await page.getByRole("radio", { name: "1h", exact: true }).click();
  await page.getByTestId("thesis").fill(why);
  await expect(page.getByTestId("create-submit")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("create-submit").click();
  await page.waitForURL(/\/c\/\w+/, { timeout: 120_000 });
  await closePostPublish(page);

  await expect(page.getByTestId("thesis-quote")).toContainText(why, { timeout: 60_000 });
  await expect(page.getByTestId("thesis-quote")).toContainText("matches the on-chain hash");

  // B1 stage 1: the caller is asked to back their own call; the badge reads their YES from chain.
  await expect(page.getByTestId("caller-stake")).toContainText("no position", { timeout: 30_000 });
  await page.getByTestId("back-your-call").getByRole("button").click();
  await expect(page.getByTestId("trade-submit")).toContainText("$10", { timeout: 30_000 });
  await expect(page.getByTestId("trade-submit")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("trade-submit").click();
  await expect(page.getByTestId("trade-notice")).toContainText("Backed", { timeout: 120_000 });
  await expect(page.getByTestId("caller-stake")).toContainText(/Caller holds [\d.,]+ YES/, { timeout: 30_000 });
  await expect(page.getByTestId("back-your-call")).toHaveCount(0);

  // D4: holding YES on an "above" call, the Phoenix panel suggests a short of the right asset.
  await page.getByTestId("phoenix-follow").click();
  await expect(page.getByTestId("hedge-hint")).toContainText(/Short [\d.]+ SOL/, { timeout: 60_000 });
  await page.getByTestId("phoenix-follow").click();

  const take = `E2E take ${Date.now()}`;
  await page.getByTestId("take-input").fill(take);
  await page.getByTestId("take-post").click();
  const posted = page.getByTestId("take").filter({ hasText: take });
  await expect(posted).toBeVisible({ timeout: 30_000 });
  await expect(posted).toContainText(/caller/i);
  await expect(posted).toContainText("you");

  // Links are refused before anything is stored.
  await page.getByTestId("take-input").fill("pump at t.me/scam");
  await page.getByTestId("take-post").click();
  await expect(page.getByTestId("take-error")).toContainText("Links are not allowed");
  await page.screenshot({ path: "../target/e2e-takes.png", fullPage: true });
});

// B3: follow a caller from /callers; the Following tab on the board shows only their calls.
test("B3 follow a caller and filter the board", async ({ page, isMobile }) => {
  test.setTimeout(3 * 60_000);
  await page.goto("/");
  await engage(page);
  await expect(page.getByTestId("wallet-chip").filter({ visible: true })).toBeVisible({ timeout: 60_000 });

  await page.goto("/callers");
  const row = page.getByTestId("caller-row").first();
  const name = (await row.getByTestId("caller-name").innerText()).trim();
  // Phones keep Follow inside the row's details.
  if (isMobile) await row.getByRole("button", { name: /^Show details/ }).click();
  const btn = row.locator('[data-testid="follow"]:visible');
  await expect(btn).toBeEnabled({ timeout: 30_000 });
  if ((await btn.getAttribute("aria-pressed")) === "true") {
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "false", { timeout: 20_000 });
  }
  await btn.click();
  await expect(btn).toHaveText("Following", { timeout: 20_000 });

  await page.goto("/#live");
  // Wait for the follow list to load, or the empty state would show this week's picks instead.
  await expect(page.getByRole("tab", { name: /^Following · [1-9]/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("tab", { name: /^Following/ }).click();
  const live = page.locator("#live");
  await expect(live.locator("li").first().or(page.getByTestId("following-empty"))).toBeVisible({ timeout: 60_000 });
  // The board labels the house caller "House"; other callers by short address, as on /callers.
  const label = name === "Crier house" ? "House" : name;
  const rows = live.locator("li");
  for (let i = 0; i < Math.min(await rows.count(), 5); i++) await expect(rows.nth(i)).toContainText(label);

  // Unfollow from the profile leaves the board empty of them.
  await page.goto("/callers");
  const again = page.getByTestId("caller-row").first();
  if (isMobile) await again.getByRole("button", { name: /^Show details/ }).click();
  await again.locator('[data-testid="follow"]:visible').click();
  await expect(again.locator('[data-testid="follow"]:visible')).toHaveText("Follow", { timeout: 20_000 });
});

// D3: one form makes a 3-rung ladder; each call page links the others.
test("D3 ladder of three calls", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one chain run per suite");
  test.setTimeout(8 * 60_000);
  await page.goto("/new");
  await engage(page);
  await expect(page.getByTestId("wallet-chip").filter({ visible: true })).toContainText("mUSDC", { timeout: 120_000 });
  await expect(page.getByTestId("spot")).toContainText("$", { timeout: 60_000 });
  await expect(page.getByTestId("target")).not.toHaveValue("");
  await page.getByRole("radio", { name: "1h", exact: true }).click();
  await page.getByTestId("ladder-toggle").click();
  await expect(page.getByTestId("ladder-rungs").locator("li")).toHaveCount(3);
  await expect(page.getByTestId("create-submit")).toContainText("publish 3 calls", { timeout: 60_000 });
  await expect(page.getByTestId("create-submit")).toBeEnabled({ timeout: 60_000 });
  await page.getByTestId("create-submit").click();
  await page.waitForURL(/\/c\/\w+/, { timeout: 5 * 60_000 });
  await closePostPublish(page);

  const strip = page.getByTestId("ladder-strip");
  await expect(strip.locator("li")).toHaveCount(3, { timeout: 60_000 });
  await expect(strip.locator('[aria-current="page"]')).toHaveCount(1);
  const first = page.url();
  const third = strip.locator("li").nth(2).locator("a");
  const thirdTarget = ((await third.locator("span").first().innerText()).match(/\$[\d,.]+/) ?? [""])[0];
  await third.click();
  await expect(page).not.toHaveURL(first, { timeout: 60_000 });
  await expect(page.getByTestId("call-headline")).toContainText(thirdTarget, { timeout: 60_000 });
  await expect(page.getByTestId("ladder-strip").locator('[aria-current="page"]')).toContainText(thirdTarget, { timeout: 60_000 });
  await page.screenshot({ path: "../target/e2e-ladder.png" });
});

// D1: the season page shows the week, a running clock, both boards (or their empty state) and the rules.
test("D1 season page", async ({ page }) => {
  test.setTimeout(5 * 60_000);
  await page.goto("/season", { timeout: 4 * 60_000 });
  await expect(page.getByRole("heading", { name: "The leaderboard resets Sunday.", level: 1 })).toBeVisible();
  await expect(page.getByTestId("season-clock").first()).toContainText(/\d+\s*d/);
  await expect(page.getByTestId("season-callers").or(page.getByText("No callers qualify yet this week."))).toBeVisible();
  await page.getByRole("tab", { name: "Traders" }).click();
  // With three or fewer traders the podium holds them all and the board below it is empty (zero height on phones).
  await expect(page.getByTestId("season-traders").or(page.getByText("No traders qualify yet this week."))).toBeAttached();
  await expect(page.getByRole("region", { name: "Rules" })).toContainText("no real value");
});

// B2: record card renders as a PNG and the profile links to it.
test("B2 record card image", async ({ page, request }) => {
  await page.goto("/callers");
  await page.getByTestId("caller-name").first().click();
  const href = await page.getByTestId("record-image").getAttribute("href");
  expect(href).toMatch(/^\/u\/\w+\/opengraph-image$/);
  const r = await request.get(href!);
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toContain("image/png");
  // The share links sit in a popover behind "Share record".
  await page.getByRole("button", { name: "Share record" }).click();
  await expect(page.getByTestId("record-share").getByRole("link", { name: "Post on X" })).toHaveAttribute("href", /x\.com\/intent\/post/);
});

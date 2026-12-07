import { expect, test } from "@playwright/test";
import { engage } from "./helpers";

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
  await page.getByTestId("leaderboard").getByRole("link", { name: "Open profile" }).first().click();
  const pills = page.getByTestId("score-pills");
  await expect(pills).toContainText("hit");
  await expect(pills).toContainText("edge");
  await expect(pills).toContainText("contrarian");
});

// A2: the tape shows on the home page when the last day had enough trades, and items open their call.
test("A2 trade tape", async ({ page, request }) => {
  const r = await request.get("/api/activity/recent");
  expect(r.ok()).toBeTruthy();
  const tape = await r.json();
  expect(Array.isArray(tape.items)).toBe(true);
  await page.goto("/");
  if (tape.lastDay < 3 || tape.items.length === 0) {
    await expect(page.getByTestId("trade-tape")).toHaveCount(0);
    return;
  }
  const first = page.getByTestId("trade-tape").getByTestId("tape-item").first();
  await expect(first).toContainText(/backed|faded|sold|flipped/);
  await expect(first).toHaveAttribute("href", /^\/c\/\w+$/);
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
  await expect(page.getByTestId("wallet-chip")).toContainText("mUSDC", { timeout: 120_000 });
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

  await page.getByTestId("wallet-chip").click();
  await page.getByTestId("portfolio-link").click();
  await expect(page).toHaveURL(/\/me$/);
  const row = page.getByTestId("position-row").filter({ hasText: headline });
  await expect(row).toBeVisible({ timeout: 60_000 });
  await expect(row).toContainText("YES");
  await expect(row).toContainText("≈");
  await page.screenshot({ path: "../target/e2e-portfolio.png", fullPage: true });
});

// B2: record card renders as a PNG and the profile links to it.
test("B2 record card image", async ({ page, request }) => {
  await page.goto("/callers");
  await page.getByTestId("leaderboard").getByRole("link", { name: "Open profile" }).first().click();
  const href = await page.getByTestId("record-image").getAttribute("href");
  expect(href).toMatch(/^\/u\/\w+\/opengraph-image$/);
  const r = await request.get(href!);
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toContain("image/png");
  await expect(page.getByTestId("record-share").getByRole("link", { name: "Post on X" })).toHaveAttribute("href", /x\.com\/intent\/post/);
});

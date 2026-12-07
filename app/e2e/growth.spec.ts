import { expect, test } from "@playwright/test";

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

import { expect, test } from "@playwright/test";

// B5: caller scores on the leaderboard and the profile (read from devnet).
test("B5 leaderboard shows edge and sorts by it", async ({ page, isMobile }) => {
  await page.goto("/callers");
  const board = page.getByTestId("leaderboard");
  await expect(board).toBeVisible();
  if (!isMobile) {
    await expect(board.getByTestId("edge").first()).toHaveText(/^(–|[+−]\d+ pts)$/);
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

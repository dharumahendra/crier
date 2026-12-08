import { expect, type Page } from "@playwright/test";

/**
 * A human gesture starts wallet funding. A key press before hydration is not seen,
 * so repeat it until the app has recorded the gesture.
 */
export async function engage(page: Page) {
  await expect
    .poll(
      async () => {
        await page.keyboard.press("Shift");
        return page.evaluate(() => sessionStorage.getItem("crier-engaged"));
      },
      { timeout: 30_000, intervals: [250, 500, 1000] },
    )
    .toBe("1");
}

/** O1: a freshly published call opens with the post-publish sheet; check it, then close it. */
export async function closePostPublish(page: Page) {
  const sheet = page.getByTestId("post-publish");
  await expect(sheet).toContainText("Your call is live.", { timeout: 60_000 });
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
}

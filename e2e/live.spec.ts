/** Looks at the real site without storing anything: no library, no game, no player. */
import { expect, test } from "@playwright/test";

test("the site is up and its database answers", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Otter knows." })).toBeVisible();
  // Only shown once Convex has replied. Real PINs never start with 0.
  await page.goto("/play/000000");
  await expect(page.getByText("No game with that PIN")).toBeVisible({ timeout: 20_000 });
  expect(errors).toEqual([]);
});

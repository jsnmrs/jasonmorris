import { test, expect } from "@playwright/test";

// The statement text is read from .github/ACCESSIBILITY.md at build time.
// The page layout prints the h1, so the file's own title must not reach
// the page as a second one.
const SECTIONS = [
  "Accessibility features",
  "Accessibility updates",
  "Send me feedback",
];

test.describe("/accessibility/", () => {
  test.beforeEach(async ({ page }) => {
    // Keep the run deterministic: block requests that leave the site
    await page.route(
      (url) => url.hostname !== "localhost",
      (route) => route.abort(),
    );
    await page.goto("/accessibility/");
  });

  test("has a single h1 from the page layout", async ({ page }) => {
    await expect(page.locator("h1")).toHaveText(["Accessibility"]);
  });

  test("renders every section of the statement", async ({ page }) => {
    await expect(page.locator("main h2")).toHaveText(SECTIONS);
  });
});

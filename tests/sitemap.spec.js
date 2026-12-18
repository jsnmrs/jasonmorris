import { test, expect } from "@playwright/test";

// One page per tag. Tag pages come from a single paginated template, so
// they drop out of the site map unless every page joins the collections.
const TAG_PAGES = ["/bikes/", "/code/", "/photo/", "/diy/"];

/**
 * Fetches the sitemap and returns the path of every listed URL
 * @param {import("@playwright/test").APIRequestContext} request - Playwright request fixture
 * @returns {Promise<string[]>} - URL paths, without the site origin
 */
const sitemapPaths = async (request) => {
  const response = await request.get("/sitemap.xml");
  expect(response.ok()).toBe(true);
  const xml = await response.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (match) => new URL(match[1]).pathname,
  );
};

test.describe("/sitemap.xml", () => {
  for (const path of TAG_PAGES) {
    test(`lists ${path}`, async ({ request }) => {
      expect(await sitemapPaths(request)).toContain(path);
    });
  }

  test("does not list repository files", async ({ request }) => {
    const paths = await sitemapPaths(request);
    expect(paths.filter((path) => path.startsWith("/.github/"))).toEqual([]);
  });

  test("does not list the error page", async ({ request }) => {
    expect(await sitemapPaths(request)).not.toContain("/404.html");
  });
});

test("repository files are not built as pages", async ({ request }) => {
  const response = await request.get("/.github/ACCESSIBILITY/");
  expect(response.status()).toBe(404);
});

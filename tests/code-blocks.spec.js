import { test, expect } from "@playwright/test";

const PAGES = [
  "/code/ide-switching/",
  "/code/rotating-ssh-keys/",
  "/styleguide/",
];
const CODE_BLOCKS = 'pre[class*="language-"]';

// 320 CSS px is the WCAG 1.4.10 reflow breakpoint (400% zoom at 1280px)
for (const width of [1280, 320]) {
  test.describe(`code blocks at ${width}px`, () => {
    test.use({ viewport: { width, height: 700 } });

    test.beforeEach(async ({ page }) => {
      // Keep the run deterministic: block requests that leave the site
      await page.route(
        (url) => url.hostname !== "localhost",
        (route) => route.abort(),
      );
    });

    // innerText follows the rendered white space, so collapsed line
    // breaks and indentation show up as a mismatch
    test("keep line breaks", async ({ page }) => {
      await page.goto("/code/ide-switching/");
      const text = await page.locator(CODE_BLOCKS).innerText();
      expect(text.trim().split("\n")).toEqual([
        'alias a="atom ."',
        'alias c="code ."',
        'alias n="nova ."',
        'alias s="subl ."',
      ]);
    });

    test("keep indentation", async ({ page }) => {
      await page.goto("/styleguide/");
      const text = await page.locator("pre.language-html").innerText();
      expect(text).toContain("\n      <li>List Item 2.1</li>\n");
    });

    for (const path of PAGES) {
      test(`${path} blocks wrap without scrolling`, async ({ page }) => {
        await page.goto(path);
        const overflows = await page
          .locator(CODE_BLOCKS)
          .evaluateAll((blocks) =>
            blocks.map((block) => block.scrollWidth - block.clientWidth),
          );
        expect(overflows.length).toBeGreaterThan(0);
        expect(Math.max(...overflows)).toBeLessThanOrEqual(0);
      });
    }

    // Wrapping has to hold for code with nowhere to break, because
    // the blocks can't be scrolled by keyboard
    test("wrap a long unbroken string", async ({ page }) => {
      await page.goto("/code/ide-switching/");
      const overflow = await page.locator(CODE_BLOCKS).evaluate((block) => {
        block.querySelector("code").textContent = "x".repeat(500);
        return block.scrollWidth - block.clientWidth;
      });
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });
}

// Blocks that never scroll don't need to be tab stops or named regions
for (const path of [...PAGES, "/atom.xml"]) {
  test(`${path} code blocks are not focusable regions`, async ({ request }) => {
    const source = await (await request.get(path)).text();
    const tags = source.match(/(?:<|&lt;)pre class=.*?(?:>|&gt;)/g);
    expect(tags).not.toBeNull();
    for (const tag of tags) {
      expect(tag).not.toMatch(/tabindex|role=|aria-label/);
    }
    expect(source).not.toContain("code-label");
  });
}

import { test, expect } from "@playwright/test";

// Minimal stand-in for the YouTube iframe API so the audio player tests
// exercise this site's code deterministically, without network access.
// window.__ytStubEnd() simulates the track reaching its end, and
// window.__ytStubCalls records the playback methods the page called.
const YT_STUB = `
  window.YT = {
    PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 },
    Player: function (elementId, config) {
      let state = -1;
      window.__ytStubCalls = [];
      const player = {
        playVideo() { window.__ytStubCalls.push("playVideo"); state = 1; config.events.onStateChange({ data: 1 }); },
        pauseVideo() { window.__ytStubCalls.push("pauseVideo"); state = 2; config.events.onStateChange({ data: 2 }); },
        setVolume() {},
        getPlayerState() { return state; },
      };
      window.__ytStubEnd = function () { state = 0; config.events.onStateChange({ data: 0 }); };
      setTimeout(function () { config.events.onReady({ target: player }); }, 0);
      return player;
    },
  };
  if (window.onYouTubeIframeAPIReady) window.onYouTubeIframeAPIReady();
`;

test("video facade hands keyboard focus to a titled iframe", async ({
  page,
}) => {
  // The iframe never needs to load real video content for this test
  await page.route(
    (url) => url.hostname !== "localhost",
    (route) => route.fulfill({ contentType: "text/html", body: "" }),
  );
  await page.goto("/bikes/deck-dancing-via-tripod/");

  const link = page.locator(".facade__link");
  await link.focus();
  await page.keyboard.press("Enter");

  const iframe = page.locator(".facade__video iframe");
  await expect(iframe).toHaveAttribute("title", / — embedded video$/);
  await expect(iframe).not.toHaveAttribute("src", /showinfo/);
  await expect(link).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement.tagName)).toBe(
    "IFRAME",
  );

  // A blocked player leaves an empty frame, so focus needs an indicator
  await expect(iframe).toHaveCSS("outline-style", "solid");
  await expect(iframe).not.toHaveCSS("outline-width", "0px");

  // A plain link to the video survives when the player can't load
  const fallback = page.getByRole("link", {
    name: "Watch Deck dancing. on YouTube",
  });
  await expect(fallback).toHaveAttribute(
    "href",
    "https://www.youtube.com/watch?v=HzNKYFt2rqg",
  );
  await expect(fallback.locator("em")).toHaveText("Deck dancing.");

  // The outline follows focus out of the frame and back into it
  await page.keyboard.press("Tab");
  await expect(fallback).toBeFocused();
  await expect(iframe).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Shift+Tab");
  await expect(iframe).toHaveCSS("outline-style", "solid");
});

test("video link and home link show a focus ring clear of their edges", async ({
  page,
}) => {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.abort(),
  );

  // Tab from the top of the page so :focus-visible matches
  async function tabTo(locator) {
    for (let presses = 0; presses < 20; presses++) {
      await page.keyboard.press("Tab");
      if (await locator.evaluate((el) => el === document.activeElement)) return;
    }
    throw new Error("Tab never reached the element");
  }

  await page.goto("/bikes/deck-dancing-via-tripod/");
  const videoLink = page.locator(".facade__link");
  await tabTo(videoLink);
  await expect(videoLink).toHaveCSS("outline-style", "solid");
  await expect(videoLink).toHaveCSS("box-shadow", "none");
  const darkRing = await videoLink.evaluate(
    (el) => getComputedStyle(el).outlineColor,
  );
  expect(darkRing).toBe(
    await page.evaluate(() => getComputedStyle(document.body).color),
  );

  // The audiograph pages have a black background, so the ring is yellow
  await page.goto("/one/");
  const homeLink = page.locator(".circle");
  await tabTo(homeLink);
  await expect(homeLink).toHaveCSS("outline-style", "solid");
  const lightRing = await homeLink.evaluate(
    (el) => getComputedStyle(el).outlineColor,
  );
  expect(lightRing).not.toBe(darkRing);
  expect(lightRing).not.toBe("rgba(0, 0, 0, 0)");
});

test("audio player button label follows the real player state", async ({
  page,
}) => {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({ contentType: "application/javascript", body: YT_STUB }),
  );
  await page.goto("/one/");

  const button = page.locator("#play-pause-btn");
  await expect(button).toBeEnabled();
  await expect(page.locator("#volume-control")).toBeEnabled();
  await expect(page.locator("#player-status")).toHaveText("Player ready.");

  await button.click();
  await expect(button).toHaveText("Pause");

  await page.evaluate(() => window.__ytStubEnd());
  await expect(button).toHaveText("Play");
});

test("audio player button pauses on the second click", async ({ page }) => {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({ contentType: "application/javascript", body: YT_STUB }),
  );
  await page.goto("/one/");

  const button = page.locator("#play-pause-btn");
  await button.click();
  await expect(button).toHaveText("Pause");

  await button.click();
  await expect(button).toHaveText("Play");
  expect(await page.evaluate(() => window.__ytStubCalls)).toEqual([
    "playVideo",
    "pauseVideo",
  ]);
});

const LOAD_FAILURE = "The player couldn’t load. Use the YouTube link instead.";

test("audio player reports a blocked API and offers a YouTube link", async ({
  page,
}) => {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.abort(),
  );
  await page.goto("/one/");

  const status = page.locator("#player-status");
  await expect(status).toHaveAttribute("role", "status");
  await expect(status).toHaveText(LOAD_FAILURE);
  await expect(page.locator("#play-pause-btn")).toBeDisabled();
  await expect(page.locator("#volume-control")).toBeDisabled();
  await expect(
    page.getByRole("link", { name: "Listen to Kim and Jessie on YouTube" }),
  ).toHaveAttribute("href", "https://www.youtube.com/watch?v=n5cgzcjqOtE");
});

test("audio player reports an API that never finishes loading", async ({
  page,
}) => {
  await page.clock.install();
  // Leave the request hanging so neither load nor error ever fires
  await page.route("https://www.youtube.com/iframe_api", () => {});
  await page.goto("/one/", { waitUntil: "domcontentloaded" });

  const status = page.locator("#player-status");
  await expect(status).toHaveText("");

  await page.clock.fastForward(10000);
  await expect(status).toHaveText(LOAD_FAILURE);
  await expect(page.locator("#play-pause-btn")).toBeDisabled();
  await expect(page.locator("#volume-control")).toBeDisabled();
});

test("audiograph pages link to the song without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();

  for (const [path, name, id] of [
    ["/one/", "Listen to Kim and Jessie on YouTube", "n5cgzcjqOtE"],
    ["/two/", "Listen to Help Yourself on YouTube", "08csQL31Bhc"],
    ["/three/", "Listen to Perfect Day on YouTube", "9wxI4KK9ZYo"],
  ]) {
    await page.goto(path);
    await expect(page.locator(".control-panel")).toBeHidden();
    await expect(page.getByRole("link", { name })).toHaveAttribute(
      "href",
      `https://www.youtube.com/watch?v=${id}`,
    );
  }

  await context.close();
});

test("audiograph styles load from the document head", async ({ page }) => {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.abort(),
  );
  await page.goto("/one/");

  await expect(page.locator("body style")).toHaveCount(0);
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(0, 0, 0)",
  );
});

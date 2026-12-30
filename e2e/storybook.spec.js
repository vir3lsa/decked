const { test, expect, takeSlides, boxOf, drag, expectSlide } = require("./helpers");

async function openStory(page, id) {
  await page.goto(`/iframe.html?id=${id}&viewMode=story`);
  const card = page.locator("#storybook-root .nudgeBox .card").first();
  // Storybook may still be compiling.
  await card.waitFor({ timeout: 60_000 });
  // Give the story's stacks a moment to fill.
  await page.waitForTimeout(500);
  return card;
}

const dragToEmptySpace = async (page, card) => {
  const start = await boxOf(card);
  const from = await drag(page, start, { x: start.x + 500, y: start.y + 120 });
  return { from, to: start };
};

const stories = [
  { id: "decked-stack--full-deck", cards: 52 },
  { id: "decked-stack--no-spread", cards: 1 },
  { id: "decked-playmat--with-card-stacks", cards: 1 }
];

for (const { id, cards } of stories) {
  test(`${id} slides a dropped card home`, async ({ page }) => {
    const card = await openStory(page, id);

    const { from, to } = await dragToEmptySpace(page, card);
    await expect.poll(() => page.evaluate(() => window.slides.length)).toBeGreaterThan(0);
    await expect(page.locator(".animation")).toHaveCount(0);

    const [slide] = await takeSlides(page);
    expectSlide(slide, { from, to, cards });
    await expect(card).toHaveCSS("opacity", "1");
  });
}

test("a card outside of any stack can be dragged without sliding", async ({ page }) => {
  const card = await openStory(page, "decked-card--ace-of-spades");

  await dragToEmptySpace(page, card);
  await page.waitForTimeout(500);

  expect(await takeSlides(page)).toEqual([]);
  await expect(card).toHaveCSS("opacity", "1");
});

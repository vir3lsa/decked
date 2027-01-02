const { test: base, expect } = require("@playwright/test");

// Notes down every sliding preview that appears, in page coordinates. Runs in the page, so it can't use anything from
// this file.
const recordSlides = () => {
  const entries = new WeakMap();
  window.slides = [];

  new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.type === "attributes" ? [mutation.target] : mutation.addedNodes) {
        if (node.classList?.contains("animation")) {
          if (!entries.has(node)) {
            entries.set(node, {});
            window.slides.push(entries.get(node));
          }

          // The slide's styles are relative to its layer, which may be scaled and needn't be at the top left.
          const layer = node.parentElement;

          if (!layer) {
            continue;
          }

          let scale = 1;

          for (let element = layer; element; element = element.parentElement) {
            const { transform } = getComputedStyle(element);
            scale *= transform === "none" ? 1 : new DOMMatrix(transform).a;
          }

          const origin = layer.getBoundingClientRect();
          const [, dx = 0, dy = 0] =
            node.style.transform.match(/translate\(([-\d.e]+)(?:px)?(?:, ([-\d.e]+)(?:px)?)?\)/) ?? [];

          Object.assign(entries.get(node), {
            left: origin.left + window.scrollX + parseFloat(node.style.left) * scale,
            top: origin.top + window.scrollY + parseFloat(node.style.top) * scale,
            dx: dx * scale,
            dy: dy * scale,
            cards: node.querySelectorAll(".card").length
          });
        }
      }
    }
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["style"] });
};

const test = base.extend({
  // Every test also fails if the page throws or logs an error.
  page: async ({ page }, use) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && !message.text().includes("404")) {
        errors.push(message.text());
      }
    });
    await page.addInitScript(recordSlides);
    await use(page);
    expect(errors).toEqual([]);
  }
});

// Returns the slides seen since the last call.
const takeSlides = (page) => page.evaluate(() => window.slides.splice(0));

const boxOf = async (locator) => {
  const { x, y } = await locator.boundingBox();
  return { x, y };
};

// Drags `card` (its top left corner, in viewport coordinates) and lets go with the pointer at `to`, which may be a
// function of where the pointer started and where the card was by then. `whileHeld` is called just before letting go,
// with where the dragged card should be on screen. Returns where it was when released, in page coordinates.
async function drag(page, card, to, whileHeld) {
  const grab = { x: card.x + 40, y: card.y + 15 };
  await page.mouse.move(grab.x, grab.y);
  // Let the card finish rising under the pointer.
  await page.waitForTimeout(250);
  const hovered = await page.evaluate(({ x, y }) => {
    const rect = document.elementFromPoint(x, y).getBoundingClientRect();
    return { x: rect.left, y: rect.top };
  }, grab);
  const release = typeof to === "function" ? to(grab, hovered) : to;

  await page.mouse.down();
  await page.mouse.move(grab.x + 20, grab.y + 30, { steps: 4 });
  await page.mouse.move(release.x, release.y, { steps: 8 });
  // react-dnd only takes note of the pointer once per frame.
  await page.waitForTimeout(80);
  const held = { x: release.x - (grab.x - hovered.x), y: release.y - (grab.y - hovered.y) };
  await whileHeld?.(held);
  const scroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  await page.mouse.up();

  return { x: held.x + scroll.x, y: held.y + scroll.y };
}

const expectNear = (actual, expected, message) => {
  expect(Math.abs(actual.x - expected.x), `${message} (x: ${actual.x}, not ${expected.x})`).toBeLessThanOrEqual(1.5);
  expect(Math.abs(actual.y - expected.y), `${message} (y: ${actual.y}, not ${expected.y})`).toBeLessThanOrEqual(1.5);
};

function expectSlide(slide, { from, to, cards = 1 }) {
  expect(slide, "a slide").toBeDefined();
  expectNear({ x: slide.left, y: slide.top }, from, "slide starts where the card was released");
  expectNear({ x: slide.left + slide.dx, y: slide.top + slide.dy }, to, "slide ends at the destination");
  expect(slide.cards, "number of cards sliding").toBe(cards);
}

module.exports = { test, expect, takeSlides, boxOf, drag, expectNear, expectSlide };

const { test, expect, takeSlides, boxOf, drag, expectNear, expectSlide } = require("./helpers");
const { positionMap } = require("../src/card/common");
const { CARD_HEIGHT, SPREAD_FACTOR } = require("../src/common/constants");

// Indices of the first of each kind of stack on the board.
const SPACE = 0;
const SUIT = 4;
const COL = 8;
const columns = [...Array(8).keys()].map((index) => COL + index);

// Cards are only identifiable on screen by which part of the deck image they show.
const cardsByImagePosition = Object.fromEntries(
  Object.entries(positionMap).flatMap(([suit, ranks]) =>
    Object.entries(ranks).map(([rank, { x, y }]) => [
      `${x}px ${y}px`,
      { suit, rank: Number(rank), red: suit === "hearts" || suit === "diamonds" }
    ])
  )
);

// Deals are random, so give Math.random a seed (taken from the URL) to make them repeatable.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let state = Number(new URLSearchParams(window.location.search).get("seed"));
    Math.random = () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
});

// Cards can only be dragged when nothing is moving.
async function waitUntilIdle(page) {
  await expect(page.locator(".animation")).toHaveCount(0);
  await expect(page.locator(".bottomRow .nudgeBox.draggable").first()).toBeAttached();
}

// Waits for a slide to start, and for it and any automatic moves after it to finish.
async function finishSlides(page) {
  await expect.poll(() => page.evaluate(() => window.slides.length)).toBeGreaterThan(0);
  await waitUntilIdle(page);
  return takeSlides(page);
}

async function deal(page, seed = 1) {
  await page.goto(`/?seed=${seed}`);
  await page.waitForFunction(() => {
    const cards = [...document.querySelectorAll(".stack .card")];
    return cards.length === 52 && cards.every((card) => card.style.backgroundPosition);
  });
  await waitUntilIdle(page);
  return readBoard(page);
}

async function readBoard(page) {
  const stacks = await page.evaluate(() =>
    [...document.querySelectorAll(".stack")].map((stack) => {
      const empty = stack.querySelector(".empty").getBoundingClientRect();
      return {
        x: empty.left,
        y: empty.top,
        scale: empty.width / stack.querySelector(".empty").offsetWidth,
        cards: [...stack.querySelectorAll(".card")].map((card) => {
          const rect = card.getBoundingClientRect();
          return { image: card.style.backgroundPosition, x: rect.left, y: rect.top, opacity: card.style.opacity };
        })
      };
    })
  );

  return stacks.map((stack) => ({
    ...stack,
    cards: stack.cards.map((card) => ({ ...card, ...cardsByImagePosition[card.image] }))
  }));
}

// Deals games until one has the cards that `predicate` is looking for.
async function findDeal(page, predicate) {
  for (let seed = 1; seed < 600; seed++) {
    const board = await deal(page, seed);
    const found = predicate(board);

    if (found) {
      return { board, ...found };
    }
  }

  throw Error("No suitable deal");
}

const top = (stack) => stack.cards[stack.cards.length - 1];
const contents = (board) => board.map((stack) => stack.cards.map((card) => `${card.rank} of ${card.suit}`));
const fits = (card, onto) => card.red !== onto.red && onto.rank === card.rank + 1;
const over = (stack) => ({ x: (top(stack) ?? stack).x + 70, y: (top(stack) ?? stack).y + 90 });
const nextPlace = (column) => ({ x: column.x, y: column.y + column.cards.length * SPREAD_FACTOR * column.scale });
const undoButton = (page) => page.getByRole("button", { name: "UNDO (Z/U)" });
const playmatScale = async (page) => Number(await page.locator("[data-scale]").getAttribute("data-scale"));
const pageWidths = (page) =>
  page.evaluate(() => ({
    window: window.innerWidth,
    visible: document.documentElement.clientWidth,
    scrollable: document.documentElement.scrollWidth
  }));

// Adds a stylesheet to the game's page before any of its scripts run.
async function addStyle(page, css) {
  await page.route(/\?seed=/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace("</head>", `<style>${css}</style></head>`) });
  });
}

test("slides a dropped card to a free cell, and the move can be undone", async ({ page }) => {
  const board = await deal(page);

  const from = await drag(page, top(board[COL]), over(board[SPACE]));
  const [slide] = await finishSlides(page);

  expectSlide(slide, { from, to: board[SPACE] });
  const moved = await readBoard(page);
  expect(moved[SPACE].cards).toHaveLength(1);
  expect(moved[COL].cards).toHaveLength(board[COL].cards.length - 1);
  expect(moved.flatMap((stack) => stack.cards).filter((card) => card.opacity !== "1")).toEqual([]);

  await page.keyboard.press("z");
  await expect.poll(async () => contents(await readBoard(page))).toEqual(contents(board));
});

// The first move enables the undo button. Anything transitioning alongside the card can make the slide judder.
test("enables the undo button without a transition on the first move", async ({ page }) => {
  const board = await deal(page);
  await undoButton(page).evaluate((button) => {
    window.buttonTransitions = [];
    button.addEventListener("transitionrun", (event) => window.buttonTransitions.push(event.propertyName));
  });

  await drag(page, top(board[COL]), over(board[SPACE]));
  await finishSlides(page);

  await expect(undoButton(page)).toBeEnabled();
  expect(await page.evaluate(() => window.buttonTransitions)).toEqual([]);
});

const rejectedDrops = {
  "on a stack that won't accept it": (board) => over(board[SUIT + 3]),
  "on empty page space": () => ({ x: 1300, y: 800 }),
  "back on its own stack": (board) => ({ x: top(board[COL + 1]).x + 60, y: top(board[COL + 1]).y + 100 })
};

for (const [description, target] of Object.entries(rejectedDrops)) {
  test(`slides a card home when it's dropped ${description}`, async ({ page }) => {
    const board = await deal(page);
    const card = top(board[COL + 1]);
    expect(card.rank, "an ace would be accepted by the suit stack").not.toBe(1);
    // Slow the slide down so that there's time to look at the board part way through.
    await page.addStyleTag({ content: ".animation { transition-duration: 1.5s !important; }" });

    const from = await drag(page, card, target(board));
    await page.waitForTimeout(300);
    await expect(page.locator(".animation")).toHaveCount(1);
    expect(top((await readBoard(page))[COL + 1]).opacity, "card is hidden while it slides").toBe("0");

    const [slide] = await finishSlides(page);
    expectSlide(slide, { from, to: card });
    const after = await readBoard(page);
    expect(contents(after)).toEqual(contents(board));
    expect(top(after[COL + 1]).opacity).toBe("1");
    await expect(undoButton(page)).toBeDisabled();
  });
}

// Dragging a card that can't be moved drags any selected text instead.
test("can't select anything that would get dragged along with a card", async ({ page }) => {
  const board = await deal(page);

  await page.keyboard.press("ControlOrMeta+a");
  expect(await page.evaluate(() => String(window.getSelection()))).toBe("");

  // A buried card. The page fixture fails the test if this causes an error.
  await drag(page, board[COL].cards[0], { x: 1300, y: 800 });
  await page.waitForTimeout(200);
  expect(await takeSlides(page)).toEqual([]);
  expect(contents(await readBoard(page))).toEqual(contents(board));
});

// Emscell scales itself to the height of the window. Cards rise by 10px when hovered over, which comes to a whole number
// of pixels at these heights, so the pointer can put one back exactly where it was.
for (const [scale, height] of [
  [0.7, 650],
  [1, 993],
  [1.3, 1300]
]) {
  test(`doesn't lock up when a card is released where it came from, at scale ${scale}`, async ({ page }) => {
    await page.setViewportSize({ width: 1700, height });
    const board = await deal(page);
    const card = top(board[COL + 1]);

    await drag(page, card, (grab, hovered) => ({ x: grab.x + card.x - hovered.x, y: grab.y + card.y - hovered.y }));
    await page.waitForTimeout(500);
    expect(await takeSlides(page), "there's nowhere to slide").toEqual([]);

    await page.mouse.click(card.x + 40, card.y + 60 * scale);
    await finishSlides(page);
    expect(contents(await readBoard(page))).not.toEqual(contents(board));
  });
}

test("slides cards between columns, singly and as a sequence", async ({ page }) => {
  // A card that can go on a second card, which can then go on a third.
  const { board, i, j, k } = await findDeal(page, (board) => {
    for (const i of columns) {
      for (const j of columns) {
        for (const k of columns) {
          const distinct = new Set([i, j, k]).size === 3;

          if (distinct && board[j].cards.length > 1 && fits(top(board[i]), top(board[j]))) {
            if (fits(top(board[j]), top(board[k]))) {
              return { i, j, k };
            }
          }
        }
      }
    }
  });

  let from = await drag(page, top(board[i]), over(board[j]));
  let [slide] = await finishSlides(page);
  expectSlide(slide, { from, to: nextPlace(board[j]) });
  const paired = await readBoard(page);
  expect(paired[j].cards).toHaveLength(board[j].cards.length + 1);

  from = await drag(page, paired[j].cards.at(-2), over(paired[k]));
  [slide] = await finishSlides(page);
  expectSlide(slide, { from, to: nextPlace(paired[k]), cards: 2 });
  const moved = await readBoard(page);
  expect(moved[k].cards).toHaveLength(paired[k].cards.length + 2);

  const pair = moved[k].cards.at(-2);
  from = await drag(page, pair, { x: 1300, y: 860 });
  [slide] = await finishSlides(page);
  expectSlide(slide, { from, to: pair, cards: 2 });
  expect(contents(await readBoard(page))).toEqual(contents(moved));
});

test("slides an ace to a suit stack", async ({ page }) => {
  const { board, column } = await findDeal(page, (board) => {
    const column = columns.find((index) => top(board[index]).rank === 1);
    return column !== undefined && { column };
  });

  const from = await drag(page, top(board[column]), over(board[SUIT + 1]));
  const [slide] = await finishSlides(page);

  expectSlide(slide, { from, to: board[SUIT + 1] });
  expect((await readBoard(page))[SUIT + 1].cards.length).toBeGreaterThanOrEqual(1);
});

test("makes automatic moves after a drop", async ({ page }) => {
  // Moving a column's top card uncovers an ace.
  const { board, column } = await findDeal(page, (board) => {
    if (columns.some((index) => top(board[index]).rank === 1)) {
      return;
    }

    const column = columns.find((index) => board[index].cards.at(-2).rank === 1);
    return column !== undefined && { column };
  });

  const from = await drag(page, top(board[column]), over(board[SPACE]));
  const slides = await finishSlides(page);

  expectSlide(slides[0], { from, to: board[SPACE] });
  expect(slides.length, "the drop, then the automatic move").toBeGreaterThanOrEqual(2);
  const after = await readBoard(page);
  expect(after[SUIT].cards.length).toBeGreaterThanOrEqual(1);
  expect(after.flatMap((stack) => stack.cards).filter((card) => card.opacity !== "1")).toEqual([]);

  await undoButton(page).click();
  await expect.poll(async () => (await readBoard(page))[SUIT].cards.length).toBe(after[SUIT].cards.length - 1);
});

test("slides from the right place on a scrolled page", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 450 });
  await deal(page);
  await page.evaluate(() => window.scrollTo(0, 150));
  const scrolled = await page.evaluate(() => window.scrollY);
  expect(scrolled).toBeGreaterThan(0);
  const card = top((await readBoard(page))[COL + 1]);

  const from = await drag(page, card, { x: 1300, y: 200 }, async (held) => {
    expectNear(await boxOf(page.locator(".layerStyles .card")), held, "preview stays under the pointer");
  });
  const [slide] = await finishSlides(page);

  expectSlide(slide, { from, to: { x: card.x, y: card.y + scrolled } });
});

test("slides to the right place after the window is resized", async ({ page }) => {
  await deal(page);
  await page.setViewportSize({ width: 1400, height: 700 });
  await page.waitForTimeout(300);
  const board = await readBoard(page);

  const from = await drag(page, top(board[COL]), over(board[SPACE]));
  const [slide] = await finishSlides(page);

  expectSlide(slide, { from, to: board[SPACE] });
});

test("works when the playmat isn't at the top left of the page", async ({ page }) => {
  await addStyle(page, "#container { padding: 100px 0 0 100px; box-sizing: border-box; }");
  const board = await deal(page);

  const from = await drag(page, top(board[COL]), over(board[SPACE]), async (held) => {
    expectNear(await boxOf(page.locator(".layerStyles .card")), held, "preview stays under the pointer");
  });
  const [slide] = await finishSlides(page);

  expectSlide(slide, { from, to: board[SPACE] });
});

for (const [width, height] of [
  [1700, 1300],
  [1400, 900],
  [1400, 650]
]) {
  test(`fills a ${width}x${height} window without scrolling sideways`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await deal(page);

    const area = await page.locator(".page").boundingBox();
    expect(Math.abs(area.width - width), `width of ${area.width}`).toBeLessThanOrEqual(1);
    expect(Math.abs(area.height - height), `height of ${area.height}`).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

// The board is 1226px wide at a scale of 1.
for (const [width, height] of [
  [900, 900],
  [1000, 1300],
  [1100, 900],
  [1226, 993],
  [1500, 1300]
]) {
  test(`shrinks to the width of a ${width}x${height} window`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await deal(page);

    expect(await playmatScale(page)).toBeCloseTo(width / 1226, 3);
    expect((await pageWidths(page)).scrollable).toBe(width);
  });
}

test("doesn't shrink below 0.7, however narrow the window", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await deal(page);

  expect(await playmatScale(page)).toBe(0.7);
});

for (const height of [800, 993, 1100]) {
  test(`leaves room for a column of 12 cards in a window ${height}px high`, async ({ page }) => {
    await page.setViewportSize({ width: 1700, height });
    await deal(page);
    const scale = await playmatScale(page);
    const columnsTop = (await page.locator(".bottomRow").boundingBox()).y;

    // The page's bottom padding is needed too, or it would scroll.
    const bottom = columnsTop + (CARD_HEIGHT + 11 * SPREAD_FACTOR + 10) * scale;
    expect(bottom).toBeLessThanOrEqual(height + 1);
  });
}

const { test, expect } = require("./helpers");

// Headless browsers hide scrollbars by default. This needs one that takes up space, as they do on some systems.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

test("doesn't scroll sideways when there's a scrollbar taking up some of the width", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  // A scrollbar of a known width, and enough content to need it.
  await page.route(/\/$/, async (route) => {
    const response = await route.fetch();
    const scrollbar = "::-webkit-scrollbar { width: 15px; }";
    const tallContent = 'body::after { content: ""; display: block; height: 2000px; }';
    const style = `<style>${scrollbar} ${tallContent}</style>`;
    await route.fulfill({ response, body: (await response.text()).replace("</head>", `${style}</head>`) });
  });
  await page.goto("/");
  await expect(page.locator(".stack .card")).toHaveCount(52);

  const widths = await page.evaluate(() => ({
    window: window.innerWidth,
    visible: document.documentElement.clientWidth,
    scrollable: document.documentElement.scrollWidth
  }));

  expect(widths.visible, "width without the scrollbar").toBe(widths.window - 15);
  expect(widths.scrollable).toBe(widths.visible);
  const scale = Number(await page.locator("[data-scale]").getAttribute("data-scale"));
  expect(scale).toBeCloseTo(widths.visible / 1226, 3);
});

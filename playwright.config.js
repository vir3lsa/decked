const { defineConfig, devices } = require("@playwright/test");

const EMSCELL_URL = "http://127.0.0.1:8765";
const STORYBOOK_URL = "http://127.0.0.1:6007";

const desktop = (baseURL) => ({ ...devices["Desktop Chrome"], viewport: { width: 1400, height: 900 }, baseURL });

module.exports = defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Some tests deal many games while looking for one with the cards they need.
  timeout: 90_000,
  reporter: "list",
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "emscell", testMatch: ["emscell.spec.js", "scrollbar.spec.js"], use: desktop(EMSCELL_URL) },
    { name: "storybook", testMatch: "storybook.spec.js", use: desktop(STORYBOOK_URL) }
  ],
  // Servers are never reused, so that the tests can't run against an old build.
  webServer: [
    {
      command: "npm run build && npm run build:emscell && npm run start:emscell -- -a 127.0.0.1 -p 8765 -c-1 -s",
      url: EMSCELL_URL,
      timeout: 180_000
    },
    {
      command: "npx storybook dev -p 6007 --ci --quiet",
      url: `${STORYBOOK_URL}/iframe.html`,
      timeout: 180_000,
      // Storybook explains why it couldn't start, such as an old version of Node, on stdout.
      stdout: "pipe"
    }
  ]
});

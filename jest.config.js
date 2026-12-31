const path = require("path");

// react-dnd only ships ES modules, which Jest needs transforming.
const esModules = ["react-dnd", "react-dnd-html5-backend", "dnd-core", "@react-dnd/"];

module.exports = {
  testEnvironment: "jsdom",
  // Leaves out e2e/, which is run by Playwright.
  roots: ["<rootDir>/src", "<rootDir>/games"],
  // Passed explicitly, as .babelrc.json wouldn't otherwise apply to anything in node_modules.
  transform: { "\\.[jt]sx?$": ["babel-jest", { extends: path.join(__dirname, ".babelrc.json") }] },
  transformIgnorePatterns: [`/node_modules/(?!(${esModules.join("|")}))`],
  moduleNameMapper: {
    "\\.css$": "<rootDir>/test/styleStub.js",
    "\\.jpg$": "<rootDir>/test/imageStub.js",
    // Games import the built engine. Test them against the source instead, so there's no need to build first.
    "^(?:\\.\\./){4}lib/(.*)$": "<rootDir>/src/$1"
  },
  fakeTimers: { enableGlobally: true },
  restoreMocks: true,
  setupFiles: ["<rootDir>/test/environment.ts"],
  setupFilesAfterEnv: ["<rootDir>/test/setup.ts"]
};

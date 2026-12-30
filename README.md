# Decked
A React card game engine

## End-to-end tests

The tests in `e2e/` drag cards around Emscell and the Storybook stories in a real browser.

Before the first run, install the browser:

```
npx playwright install chromium
```

Then run them (this needs Node 22.12 or later; `nvm use` picks a suitable version):

```
npm run test:e2e
```

The engine and Emscell are built first, and servers are started on ports 8765 and 6007, which need to be free.

# Decked

Decked is a card game engine written using React JS. The repository includes the game "Emscell", which is a version of the classic game of Freecell.

## Commands

`npm run build` - builds the Decked source code.
`npm run build:emscell` - builds the Emscell game. Requires the engine to have been built beforehand.
`npm run start:emscell` - starts a web server serving Emscell. Requires Emscell to have been built beforehand.
`npm test` - runs the component tests (`*.test.tsx` and `*.test.jsx` next to what they test, with helpers in `test/`). Nothing needs building first.
`npm run test:e2e` - runs the end-to-end tests in `e2e/`. Builds the engine and Emscell itself, and starts its own servers for Emscell and Storybook.

If the game engine has been modified, `npm run build` should be run. If the game has changed, without changes to the engine, run `npm run build:emscell`. To run Emscell without building changes, just run `npm run start:emscell`.

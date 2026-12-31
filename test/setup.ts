import "@testing-library/jest-dom";
import { cleanup } from "@testing-library/react";
import { store } from "../src/model/storeModel";

// The store is shared by every Playmat, so each test has to leave it as it found it.
afterEach(() => {
  cleanup();
  jest.clearAllTimers();
  store.getActions().clearStore();
});

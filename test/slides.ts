import { act, fireEvent } from "@testing-library/react";
import { store } from "../src/model/storeModel";

export const slidingElement = () => document.querySelector(".animation");

// jsdom doesn't run CSS transitions, so this stands in for the browser saying that one has finished.
export const endTransition = (propertyName = "transform") =>
  fireEvent.transitionEnd(slidingElement() as Element, { propertyName });

// Finishes the current slide, along with any that follow from it.
export function finishSlides() {
  for (let step = 0; step < 500; step++) {
    if (jest.getTimerCount()) {
      // One timer at a time, so that React renders in between as it would in a browser.
      act(() => void jest.advanceTimersToNextTimer());
    } else if (slidingElement()) {
      endTransition();
    } else if (store.getState().animating) {
      throw Error("Locked up: still animating, but there's nothing sliding");
    } else {
      return;
    }
  }

  throw Error("The slides didn't finish");
}

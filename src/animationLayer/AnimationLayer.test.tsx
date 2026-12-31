import { act } from "@testing-library/react";
import React from "react";
import { card, renderedName } from "../../test/cards";
import { addStack, renderWithProviders } from "../../test/render";
import { endTransition, slidingElement } from "../../test/slides";
import { SLIDE_FAST_MILLIS, SLIDE_MILLIS, SPREAD_FACTOR } from "../common/constants";
import { store } from "../model/storeModel";
import AnimationLayer from "./AnimationLayer";

const destination: IStack = { name: "to", cards: ["2C"], position: { x: 300, y: 200 }, spread: false };

const renderLayer = () => {
  addStack("from", [card("KH"), card("QS")].map((c) => ({ ...c, position: { x: 10, y: 20 } })));
  addStack("to", [card("2C")], destination);
  renderWithProviders(<AnimationLayer />);
};

const slide = (payload: Partial<SlidePayload> = {}) =>
  act(() =>
    store.getActions().setSlide({
      animating: true,
      slidingCards: ["KH"],
      slidingToStack: destination,
      slideType: "slow",
      ...payload
    })
  );

const style = () => (slidingElement() as HTMLElement).style;

describe("AnimationLayer", () => {
  it("shows nothing when nothing is sliding", () => {
    renderLayer();

    expect(slidingElement()).toBeNull();
  });

  it("shows the sliding cards, spread as they were in their stack", () => {
    renderLayer();

    slide({ slidingCards: ["KH", "QS"] });

    const cards = Array.from(document.querySelectorAll<HTMLElement>(".animation .card"));
    expect(cards.map(renderedName)).toEqual(["KH", "QS"]);
    expect(cards.map((c) => c.style.top)).toEqual(["0px", `${SPREAD_FACTOR}px`]);
  });

  it("slides from where the card was to the destination stack", () => {
    renderLayer();

    slide();

    expect(style()).toMatchObject({ left: "10px", top: "20px", transform: "translate(290px, 180px)" });
  });

  it("starts from slideFrom if there is one", () => {
    renderLayer();

    slide({ slideFrom: { x: 500, y: 600 } });

    expect(style()).toMatchObject({ left: "500px", top: "600px", transform: "translate(-200px, -400px)" });
  });

  it("slides to the next free place in a spread stack", () => {
    renderLayer();

    slide({ slidingToStack: { ...destination, spread: true } });

    expect(style().transform).toBe(`translate(290px, ${180 + SPREAD_FACTOR}px)`);
  });

  it("stays put if there's no destination", () => {
    renderLayer();

    slide({ slidingToStack: undefined });

    expect(style().transform).toBe("translate(0px, 0px)");
  });

  it.each([
    ["slow", SLIDE_MILLIS],
    ["fast", SLIDE_FAST_MILLIS]
  ] as const)("makes a %s slide take %ims", (slideType, millis) => {
    renderLayer();

    slide({ slideType });

    expect(style().transition).toBe(`transform ${millis}ms ease`);
  });

  it("calls onSlideStart once", () => {
    const onSlideStart = jest.fn();
    renderLayer();

    slide({ onSlideStart });

    expect(onSlideStart).toHaveBeenCalledTimes(1);
  });

  it("calls onSlideEnd when the movement finishes, but not for other transitions", () => {
    const onSlideEnd = jest.fn();
    renderLayer();
    slide({ onSlideEnd });

    endTransition("opacity");
    expect(onSlideEnd).not.toHaveBeenCalled();

    endTransition("transform");
    expect(onSlideEnd).toHaveBeenCalledTimes(1);
  });

  it("disappears once there's nothing left to slide", () => {
    renderLayer();
    slide();

    slide({ animating: false, slidingCards: [] });

    expect(slidingElement()).toBeNull();
  });
});

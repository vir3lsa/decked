import { act, fireEvent } from "@testing-library/react";
import React from "react";
import { card, renderedName, stackContents } from "../../test/cards";
import { startDrag } from "../../test/dnd";
import { addStack, renderWithProviders } from "../../test/render";
import { finishSlides } from "../../test/slides";
import AnimationLayer from "../animationLayer";
import { SPREAD_FACTOR } from "../common/constants";
import { store } from "../model/storeModel";
import Stack from "./Stack";

type Props = React.ComponentProps<typeof Stack>;

// Normally done by the Playmat. Until then, cards are moved as part of setting up the game.
const startGame = () => act(() => store.getActions().setSetupHasRun(true));

// The stack under test is named "stack". "other" holds cards to drag onto it.
const renderStacks = (props: Partial<Props> = {}, contents = ["KH", "QS", "JD"], others = ["10C"]) => {
  addStack("stack", contents.map(card), { spread: props.spread });
  addStack("other", others.map(card));

  const { container } = renderWithProviders(
    <>
      <Stack name="stack" {...props} />
      <Stack name="other" />
      <AnimationLayer />
    </>,
  );
  const [stack, other] = Array.from(container.querySelectorAll(".stack"));
  startGame();

  return { stack, other };
};

const faces = (stack: Element) => Array.from(stack.querySelectorAll(".card"));
const boxes = (stack: Element) => Array.from(stack.querySelectorAll<HTMLElement>(".nudgeBox"));

describe("Stack", () => {
  describe("initial contents", () => {
    it("adds a full deck of 52 different cards", () => {
      renderWithProviders(<Stack name="deck" initialContents="fullDeck" spread />);

      const names = stackContents("deck");
      expect(names).toHaveLength(52);
      expect(new Set(names).size).toBe(52);
      expect(Object.keys(store.getState().cards)).toHaveLength(52);
    });

    it("gives each card the colour of its suit", () => {
      renderWithProviders(<Stack name="deck" initialContents="fullDeck" />);

      for (const { suit, colour } of Object.values(store.getState().cards)) {
        expect(colour).toBe(suit === "hearts" || suit === "diamonds" ? "red" : "black");
      }
    });

    it.each(["empty", undefined] as const)("adds no cards when initialContents is %s", (initialContents) => {
      const { container } = renderWithProviders(<Stack name="nothing" initialContents={initialContents} />);

      expect(stackContents("nothing")).toEqual([]);
      expect(container.querySelector(".card")).toBeNull();
    });

    it("keeps the cards of a stack that's already in the store", () => {
      renderStacks({ initialContents: "fullDeck" });

      expect(stackContents("stack")).toEqual(["KH", "QS", "JD"]);
    });
  });

  describe("layout", () => {
    it("shows only the top card", () => {
      const { stack } = renderStacks();

      expect(faces(stack).map(renderedName)).toEqual(["JD"]);
      expect(stack).toHaveStyle({ paddingBottom: "0px" });
    });

    it("shows every card of a spread stack, each below the last", () => {
      const { stack } = renderStacks({ spread: true });

      expect(faces(stack).map(renderedName)).toEqual(["KH", "QS", "JD"]);
      expect(boxes(stack).map((box) => box.style.top)).toEqual(["0px", `${SPREAD_FACTOR}px`, `${2 * SPREAD_FACTOR}px`]);
      expect(stack).toHaveStyle({ paddingBottom: `${2 * SPREAD_FACTOR}px` });
    });
  });

  describe("canDrag", () => {
    it("lets cards be dragged by default", () => {
      const { stack } = renderStacks({ spread: true });

      boxes(stack).forEach((box) => expect(box).toHaveClass("draggable"));
    });

    it("can be a function, which is asked about each card", () => {
      const canDrag = jest.fn((_cards, _stacks, _name, { rank }: ICard) => rank === 11);

      const { stack } = renderStacks({ spread: true, canDrag });

      expect(boxes(stack).map((box) => box.classList.contains("draggable"))).toEqual([false, false, true]);
      expect(canDrag).toHaveBeenCalledWith(
        store.getState().cards,
        store.getState().cardStacks,
        "stack",
        expect.objectContaining({ id: "KH" }),
      );
    });

    it("stops any card being dragged when false", () => {
      const { stack } = renderStacks({ canDrag: false });

      expect(boxes(stack)[0]).not.toHaveClass("draggable");
    });
  });

  describe("canDrop", () => {
    const dropOnStack = (props: Partial<Props>) => {
      const { stack, other } = renderStacks(props);

      startDrag(boxes(other)[0]).drop(stack);

      // Accepted or not, the card slides into wherever it belongs.
      finishSlides();

      return stackContents("stack").includes("10C");
    };

    it("accepts cards by default", () => {
      expect(dropOnStack({})).toBe(true);
      expect(stackContents("stack")).toEqual(["KH", "QS", "JD", "10C"]);
    });

    it("can be a function, which is asked about the dragged card", () => {
      const canDrop = jest.fn(() => false);

      expect(dropOnStack({ canDrop })).toBe(false);
      expect(canDrop).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        "stack",
        expect.objectContaining({ id: "10C" }),
      );
    });

    it.each([
      [true, "stack"],
      [false, "other"],
    ])("when %s, decides whether a clicked card can move there", (canDrop, endsUpIn) => {
      addStack("other", [card("10C")]);
      // Not added by the test first, so that the Stack registers its own canDrop.
      const { container } = renderWithProviders(
        <>
          <Stack name="stack" canDrop={canDrop} />
          <Stack name="other" />
          <AnimationLayer />
        </>,
      );
      startGame();

      fireEvent.click(container.querySelector(".nudgeBox") as Element);
      finishSlides();

      expect(stackContents(endsUpIn)).toEqual(["10C"]);
    });

    it("stops a card being dropped there when false", () => {
      expect(dropOnStack({ canDrop: false })).toBe(false);
    });
  });

  describe("drop target highlighting", () => {
    it("highlights a stack while an acceptable card is over it", () => {
      const { stack, other } = renderStacks();
      const drag = startDrag(boxes(other)[0]);

      drag.over(stack);
      expect(stack).toHaveClass("dropTarget");

      drag.cancel();
      expect(stack).not.toHaveClass("dropTarget");
    });

    it("highlights the last card of a spread stack instead", () => {
      const { stack, other } = renderStacks({ spread: true });

      startDrag(boxes(other)[0]).over(stack);

      expect(stack).not.toHaveClass("dropTarget");
      expect(faces(stack).map((face) => face.classList.contains("dropTarget"))).toEqual([false, false, true]);
    });

    it("doesn't highlight a stack that won't take the card", () => {
      const { stack, other } = renderStacks({ canDrop: () => false });

      startDrag(boxes(other)[0]).over(stack);

      expect(stack).not.toHaveClass("dropTarget");
    });
  });
});

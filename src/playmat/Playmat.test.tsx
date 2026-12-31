import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { renderedName, stackContents } from "../../test/cards";
import { startDrag } from "../../test/dnd";
import { endTransition, finishSlides, slidingElement } from "../../test/slides";
import { playAgainLabels } from "../common/constants";
import { store } from "../model/storeModel";
import Stack from "../stack";
import Playmat from "./Playmat";

type Props = React.ComponentProps<typeof Playmat>;

// A full deck in "deck", with its top card being the king of clubs, and two empty stacks.
const stacks = (
  <>
    <Stack name="deck" initialContents="fullDeck" />
    <Stack name="first" />
    <Stack name="second" />
  </>
);

const renderPlaymat = (props: Partial<Props> = {}) => {
  const { container } = render(<Playmat {...props}>{stacks}</Playmat>);
  const stack = (index: number) => container.querySelectorAll(".stack")[index];
  const topCard = (index: number) => stack(index).querySelector(".nudgeBox") as Element;

  return { container, stack, topCard };
};

const button = (name: string) => screen.getByRole("button", { name });
const queryButton = (name: string) => screen.queryByRole("button", { name });
const press = (key: string) => fireEvent.keyPress(document, { key, charCode: key.charCodeAt(0) });
const newGame = () => {
  fireEvent.click(button("NEW GAME"));
  fireEvent.click(button("YES"));
};

// Deals the top card of the deck to "first".
const dealOne: Props["setup"] = (cardStacks, moveCardThunk) => {
  const deck = cardStacks.deck.cards;
  moveCardThunk({ cards: [deck[deck.length - 1]], toStack: "first" });
};

const clickCard = (element: Element) => {
  fireEvent.click(element);
  finishSlides();
};

describe("Playmat", () => {
  describe("setup", () => {
    it("shows its stacks", () => {
      const { container } = renderPlaymat();

      expect(container.querySelectorAll(".stack")).toHaveLength(3);
    });

    it("runs once, after every stack has been added", () => {
      const setup = jest.fn();
      const view = render(<Playmat setup={setup}>{stacks}</Playmat>);

      view.rerender(<Playmat setup={setup}>{stacks}</Playmat>);

      expect(setup).toHaveBeenCalledTimes(1);
      expect(Object.keys(setup.mock.calls[0][0])).toEqual(["deck", "first", "second"]);
    });

    it("can move cards, without that counting as something to undo", () => {
      renderPlaymat({ setup: dealOne });

      expect(stackContents("first")).toEqual(["KC"]);
      expect(stackContents("deck")).toHaveLength(51);
      expect(button("UNDO (Z/U)")).toBeDisabled();
    });
  });

  describe("moving cards", () => {
    it("moves a clicked card, then allows it to be undone", () => {
      const { topCard } = renderPlaymat();

      clickCard(topCard(0));

      expect(stackContents("first")).toEqual(["KC"]);
      expect(button("UNDO (Z/U)")).toBeEnabled();
    });

    it("chooses where a clicked card goes using compareMoveStacks", () => {
      const { topCard } = renderPlaymat({
        compareMoveStacks: (first, second) => second.name.localeCompare(first.name)
      });

      clickCard(topCard(0));

      expect(stackContents("second")).toEqual(["KC"]);
    });

    it("moves a card dropped on a stack", () => {
      const { stack, topCard } = renderPlaymat();

      startDrag(topCard(0)).drop(stack(2));
      finishSlides();

      expect(stackContents("second")).toEqual(["KC"]);
      expect(stackContents("deck")).toHaveLength(51);
    });

    it("slides a card home when it's dropped outside of every stack", () => {
      const { container, topCard } = renderPlaymat();

      startDrag(topCard(0)).drop(container.querySelector(".page") as Element, { x: 700, y: 500 });

      expect(slidingElement()).toHaveStyle({ left: "700px", top: "500px", transform: "translate(-700px, -500px)" });
      finishSlides();
      expect(stackContents("deck")).toHaveLength(52);
      expect(renderedName(topCard(0).firstElementChild as Element)).toBe("KC");
      expect(topCard(0).firstElementChild).toHaveStyle({ opacity: "1" });
      expect(button("UNDO (Z/U)")).toBeDisabled();
    });
  });

  describe("onMove", () => {
    it("is told about each move", () => {
      const onMove = jest.fn(() => false);
      const { topCard } = renderPlaymat({ onMove });

      clickCard(topCard(0));

      expect(onMove).toHaveBeenCalledTimes(1);
      expect(onMove).toHaveBeenCalledWith(
        store.getState().cards,
        store.getState().cardStacks,
        expect.objectContaining({ fromStack: "deck", toStack: "first", fromTop: true }),
        expect.any(Function),
        expect.any(Function)
      );
    });

    it("can hold cards still while it makes a move of its own", () => {
      const { topCard } = renderPlaymat({ onMove: () => true });

      fireEvent.click(topCard(0));
      endTransition();
      act(() => void jest.runAllTimers());

      expect(store.getState().animating).toBe(true);
      expect(topCard(1)).not.toHaveClass("draggable");
    });
  });

  describe("undo", () => {
    const moveThenRender = (props: Partial<Props> = {}) => {
      const view = renderPlaymat(props);
      clickCard(view.topCard(0));
      return view;
    };

    const expectUndone = () => {
      expect(stackContents("deck")).toHaveLength(52);
      expect(stackContents("first")).toEqual([]);
      expect(button("UNDO (Z/U)")).toBeDisabled();
    };

    it("happens when the button is pressed", () => {
      moveThenRender();

      fireEvent.click(button("UNDO (Z/U)"));

      expectUndone();
    });

    it.each(["z", "Z", "u", "U"])("happens when %s is pressed", (key) => {
      moveThenRender();

      press(key);

      expectUndone();
    });

    it("ignores other keys", () => {
      moveThenRender();

      press("x");

      expect(stackContents("first")).toEqual(["KC"]);
    });

    it("waits until nothing is animating", () => {
      moveThenRender();
      act(() => store.getActions().setAnimating(true));

      press("z");

      expect(stackContents("first")).toEqual(["KC"]);
    });

    it("tells onUndo what's left in the history", () => {
      const onUndo = jest.fn();
      moveThenRender({ onUndo });

      fireEvent.click(button("UNDO (Z/U)"));

      expect(onUndo).toHaveBeenCalledWith(store.getState().cardStacks, [], expect.any(Function));
    });
  });

  describe("new game", () => {
    it("asks for confirmation", () => {
      renderPlaymat();

      fireEvent.click(button("NEW GAME"));

      expect(screen.getByText("Are you sure?")).toBeInTheDocument();
      expect(queryButton("UNDO (Z/U)")).toBeNull();
    });

    it("carries on with the same game if the answer is no", () => {
      const setup = jest.fn(dealOne);
      renderPlaymat({ setup });

      fireEvent.click(button("NEW GAME"));
      fireEvent.click(button("NO"));

      expect(screen.queryByText("Are you sure?")).toBeNull();
      expect(setup).toHaveBeenCalledTimes(1);
    });

    it("puts the cards back and runs setup again if the answer is yes", () => {
      const setup = jest.fn(dealOne);
      const { topCard } = renderPlaymat({ setup });
      clickCard(topCard(1));

      newGame();

      expect(setup).toHaveBeenCalledTimes(2);
      expect(stackContents("deck")).toHaveLength(51);
      expect(stackContents("first")).toEqual(["KC"]);
      expect(stackContents("second")).toEqual([]);
      expect(button("UNDO (Z/U)")).toBeDisabled();
    });

    const expectNewGame = () => {
      expect(stackContents("deck")).toHaveLength(51);
      expect(stackContents("first")).toEqual(["KC"]);
      expect(stackContents("second")).toEqual([]);
      expect(store.getState().animating).toBe(false);
      expect(button("UNDO (Z/U)")).toBeDisabled();
    };

    it("cancels a card that's sliding", () => {
      const { topCard } = renderPlaymat({ setup: dealOne });
      fireEvent.click(topCard(1));
      expect(slidingElement()).not.toBeNull();

      newGame();

      expect(slidingElement()).toBeNull();
      expect(topCard(1).firstElementChild).toHaveStyle({ opacity: "1" });
      finishSlides();
      expectNewGame();
    });

    it("cancels a card that's sliding home after a rejected drop", () => {
      const { container, topCard } = renderPlaymat({ setup: dealOne });
      startDrag(topCard(1)).drop(container.querySelector(".page") as Element, { x: 700, y: 500 });
      expect(slidingElement()).not.toBeNull();

      newGame();

      expect(slidingElement()).toBeNull();
      finishSlides();
      expectNewGame();
    });

    // Once a slide has finished, there's a short wait before the game is told about the move.
    it("cancels a move that has finished sliding but isn't over", () => {
      const onMove = jest.fn(() => false);
      const { topCard } = renderPlaymat({ setup: dealOne, onMove });
      fireEvent.click(topCard(1));
      endTransition();

      newGame();
      finishSlides();

      expect(onMove).not.toHaveBeenCalled();
      expectNewGame();
      expect(topCard(1)).toHaveClass("draggable");
    });

    it("lets cards be moved after cancelling a slide", () => {
      const onMove = jest.fn(() => false);
      const { topCard } = renderPlaymat({ setup: dealOne, onMove });
      fireEvent.click(topCard(1));
      newGame();

      clickCard(topCard(1));

      expect(stackContents("first")).toEqual([]);
      expect(stackContents("deck")).toHaveLength(52);
      expect(onMove).toHaveBeenCalledTimes(1);
    });
  });

  describe("winning", () => {
    const isWin: IsWin = (cardStacks) => cardStacks.first.cards.length === 1;

    const win = () => {
      const view = renderPlaymat({ isWin });
      clickCard(view.topCard(0));
      return view;
    };

    it("replaces the game with congratulations", () => {
      const { container } = win();

      expect(container.querySelector(".congratsTitle")).not.toBeEmptyDOMElement();
      expect(container.querySelector(".congratsMessage")?.textContent).not.toContain("undefined");
      expect(container.querySelector(".stack")).toBeNull();
      expect(queryButton("UNDO (Z/U)")).toBeNull();
    });

    it("offers another game", () => {
      jest.spyOn(Math, "random").mockReturnValue(0);
      const { container, topCard } = win();

      fireEvent.click(button(playAgainLabels[0]));

      expect(container.querySelector(".congrats")).toBeNull();
      expect(container.querySelectorAll(".stack")).toHaveLength(3);
      expect(stackContents("deck")).toHaveLength(52);
      expect(renderedName(topCard(0).firstElementChild as Element)).toBe("KC");
    });
  });
});

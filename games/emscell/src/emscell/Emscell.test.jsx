import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { cardName, renderedName, stackContents } from "../../../../test/cards";
import { startDrag } from "../../../../test/dnd";
import { finishSlides } from "../../../../test/slides";
import { store } from "../../../../src/model/storeModel";
import Emscell from "./Emscell";

const spaces = ["spaceA", "spaceB", "spaceC", "spaceD"];
const suits = ["suit1", "suit2", "suit3", "suit4"];
const columns = ["col1", "col2", "col3", "col4", "col5", "col6", "col7", "col8"];
// In the order that they're rendered.
const stackNames = [...spaces, ...suits, ...columns];
const ranks = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const upTo = (rank, suit) => ranks.slice(0, ranks.indexOf(rank) + 1).map((r) => `${r}${suit}`);

let container;

const deal = () => ({ container } = render(<Emscell />));

// Replaces the deal with a particular position. Stacks that aren't mentioned are left empty.
const arrange = (layout) => {
  deal();
  act(() => {
    const { cards, cardStacks } = store.getState();
    const ids = new Map(Object.values(cards).map((card) => [cardName(card), card.id]));

    const idOf = (name) => {
      if (!ids.has(name)) {
        throw Error(`No such card: ${name}`);
      }

      return ids.get(name);
    };

    Object.values(cardStacks).forEach((stack) => {
      store.getActions().addStack({ stack: { ...stack, cards: (layout[stack.name] ?? []).map(idOf) } });
    });
  });
};

const stackElement = (name) => container.querySelectorAll(".stack")[stackNames.indexOf(name)];
const cardElement = (name) =>
  Array.from(container.querySelectorAll(".stack .card")).find((card) => renderedName(card) === name).parentElement;
const isDraggable = (name) => cardElement(name).classList.contains("draggable");

const drag = (card, to) => {
  startDrag(cardElement(card)).drop(stackElement(to));
  finishSlides();
};

const click = (card) => {
  fireEvent.click(cardElement(card));
  finishSlides();
};

const newGame = () => {
  fireEvent.click(screen.getByRole("button", { name: "NEW GAME" }));
  fireEvent.click(screen.getByRole("button", { name: "YES" }));
};

const expectFreshDeal = () => {
  expect(columns.map((name) => stackContents(name).length)).toEqual([7, 7, 7, 7, 6, 6, 6, 6]);
  expect([...spaces, ...suits].flatMap(stackContents)).toEqual([]);
  expect(new Set(columns.flatMap(stackContents)).size).toBe(52);
};

describe("Emscell", () => {
  describe("scaling", () => {
    const originalHeight = window.innerHeight;
    const scale = () => Number(container.querySelector("[data-scale]").dataset.scale);
    // jsdom doesn't lay anything out, so say how big the window is.
    const setWindowSize = (width, height) => {
      jest.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(width);
      window.innerHeight = height;
    };

    afterEach(() => {
      window.innerHeight = originalHeight;
    });

    it.each([
      ["the width is the limit", 1103.4, 1300, 0.9],
      ["the height is the limit", 1700, 893.7, 0.9],
      ["there's room to grow, but not past 1.3", 2500, 1500, 1.3],
      ["the window is too narrow, but not below 0.7", 600, 900, 0.7],
      ["the window is too short, but not below 0.7", 1700, 500, 0.7]
    ])("fits the board to the window when %s", (_, width, height, expected) => {
      setWindowSize(width, height);

      deal();

      expect(scale()).toBeCloseTo(expected);
    });

    it("changes when the window is resized", () => {
      setWindowSize(1226, 993);
      deal();
      expect(scale()).toBe(1);

      setWindowSize(981, 993);
      fireEvent(window, new Event("resize"));

      expect(scale()).toBeCloseTo(0.8);
    });
  });

  describe("the deal", () => {
    it("puts the whole deck into the columns", () => {
      deal();

      expectFreshDeal();
      expect(container.querySelectorAll(".bottomRow .card")).toHaveLength(52);
    });

    it("is shuffled", () => {
      const random = jest.spyOn(Math, "random").mockReturnValue(0);
      const view = render(<Emscell />);
      const first = columns.map(stackContents);
      view.unmount();
      act(() => store.getActions().clearStore());

      random.mockReturnValue(0.999);
      deal();

      expect(columns.map(stackContents)).not.toEqual(first);
    });

    it("can be done again", () => {
      deal();
      const topCard = stackContents("col1").at(-1);
      click(topCard);

      newGame();

      expectFreshDeal();
    });
  });

  describe("free cells", () => {
    it("take a single card", () => {
      arrange({ col1: ["9S", "5H"] });

      drag("5H", "spaceB");

      expect(stackContents("spaceB")).toEqual(["5H"]);
      expect(stackContents("col1")).toEqual(["9S"]);
    });

    it("take no more than one card", () => {
      arrange({ spaceB: ["KD"], col1: ["5H"] });

      drag("5H", "spaceB");

      expect(stackContents("spaceB")).toEqual(["KD"]);
      expect(stackContents("col1")).toEqual(["5H"]);
    });

    it("don't take a sequence", () => {
      arrange({ col1: ["6S", "5H"] });

      drag("6S", "spaceA");

      expect(stackContents("spaceA")).toEqual([]);
      expect(stackContents("col1")).toEqual(["6S", "5H"]);
    });
  });

  describe("suit stacks", () => {
    it("start with an ace", () => {
      arrange({ col1: ["AH"], col2: ["2S"] });

      drag("2S", "suit1");
      expect(stackContents("suit1")).toEqual([]);

      drag("AH", "suit1");
      expect(stackContents("suit1")).toEqual(["AH"]);
    });

    it("are built upwards in one suit", () => {
      arrange({ suit1: ["AH"], col1: ["2D"], col2: ["3H"], col3: ["2H"] });

      drag("2D", "suit1");
      drag("3H", "suit1");
      expect(stackContents("suit1")).toEqual(["AH"]);

      drag("2H", "suit1");
      expect(stackContents("suit1").slice(0, 2)).toEqual(["AH", "2H"]);
    });

    it("don't give cards back", () => {
      arrange({ suit1: ["AH", "2H"] });

      expect(isDraggable("2H")).toBe(false);
      click("2H");

      expect(stackContents("suit1")).toEqual(["AH", "2H"]);
    });
  });

  describe("columns", () => {
    it("take any card when empty", () => {
      arrange({ col1: ["9S", "5H"] });

      drag("5H", "col2");

      expect(stackContents("col2")).toEqual(["5H"]);
    });

    it.each([
      ["8H", true, "is one lower and the other colour"],
      ["8D", true, "is one lower and the other colour"],
      ["8C", false, "is the same colour"],
      ["7H", false, "is two lower"],
      ["10H", false, "is higher"]
    ])("on a 9S, take %s: %s, as it %s", (card, accepted) => {
      arrange({ col1: [card], col2: ["9S"] });

      drag(card, "col2");

      expect(stackContents("col2")).toEqual(accepted ? ["9S", card] : ["9S"]);
    });
  });

  describe("sequences", () => {
    it("can be dragged from any card that starts a run of alternating colours", () => {
      arrange({ col1: ["KD", "9S", "8H", "7C"], col2: ["JS", "10C", "9H"], col3: ["6S", "4H", "3C"] });

      expect(["KD", "9S", "8H", "7C"].map(isDraggable)).toEqual([false, true, true, true]);
      expect(["JS", "10C", "9H"].map(isDraggable)).toEqual([false, true, true]);
      expect(["6S", "4H", "3C"].map(isDraggable)).toEqual([false, true, true]);
    });

    it("move together", () => {
      arrange({ col1: ["KD", "9S", "8H"], col2: ["10D"] });

      drag("9S", "col2");

      expect(stackContents("col2")).toEqual(["10D", "9S", "8H"]);
      expect(stackContents("col1")).toEqual(["KD"]);
    });

    const run = ["QH", "JC", "10D", "9S", "8H", "7C", "6D", "5S", "4H", "3C", "2D"];
    // For each card in the run, another card that the run could be moved onto from that point.
    const parents = ["KC", "QD", "JS", "10H", "9C", "8D", "7S", "6H", "5C", "4D", "3S"];
    const blockers = ["2S", "2H", "2C", "KH", "KD", "KS", "QS", "QC", "JH", "JD"];
    const limits = [
      [0, 0, 1],
      [1, 0, 2],
      [4, 0, 5],
      [0, 1, 2],
      [1, 1, 4],
      [4, 1, 10],
      [0, 2, 4]
    ];

    // Moves the last `length` cards of the run, leaving the given number of free cells and empty columns.
    const tryToMove = (length, freeCells, emptyColumns) => {
      const moving = run.slice(-length);
      const spare = [...blockers];
      const layout = { col1: moving, col2: [parents[run.indexOf(moving[0])]] };
      spaces.slice(freeCells).forEach((name) => (layout[name] = [spare.pop()]));
      columns.slice(2 + emptyColumns).forEach((name) => (layout[name] = [spare.pop()]));
      arrange(layout);

      drag(moving[0], "col2");

      return stackContents("col2").length === length + 1;
    };

    it.each(limits)("with %i free cells and %i empty columns, can be up to %i long", (freeCells, empty, longest) => {
      expect(tryToMove(longest, freeCells, empty)).toBe(true);
    });

    it.each(limits)("with %i free cells and %i empty columns, can't be longer than %i", (freeCells, empty, longest) => {
      expect(tryToMove(longest + 1, freeCells, empty)).toBe(false);
    });

    it("don't count the empty column that they're moving to", () => {
      arrange({
        spaceA: ["2S"],
        spaceB: ["2H"],
        spaceC: ["2D"],
        spaceD: ["2C"],
        col1: ["9S", "8H"],
        ...Object.fromEntries(columns.slice(2).map((name, index) => [name, [blockers[index + 4]]]))
      });

      drag("9S", "col2");

      expect(stackContents("col2")).toEqual([]);
    });
  });

  describe("automatic moves", () => {
    it("send cards to the suit stacks, one after another", () => {
      arrange({ col1: ["3H", "2H", "AH", "9S"] });

      drag("9S", "spaceA");

      expect(stackContents("suit1")).toEqual(["AH", "2H", "3H"]);
      expect(stackContents("col1")).toEqual([]);
    });

    it("take cards from the free cells too", () => {
      arrange({ spaceA: ["2H"], col1: ["AH", "9S"] });

      drag("9S", "col2");

      expect(stackContents("suit1")).toEqual(["AH", "2H"]);
      expect(stackContents("spaceA")).toEqual([]);
    });

    it("leave a card that another card could be put on", () => {
      arrange({ suit1: ["AH", "2H"], col1: ["3H", "9S"], col2: ["2S"] });

      drag("9S", "spaceA");

      expect(stackContents("col1")).toEqual(["3H"]);
      expect(stackContents("suit1")).toEqual(["AH", "2H"]);
    });
  });

  describe("clicking a card", () => {
    it("sends it to a suit stack if it can go there", () => {
      arrange({ col1: ["AH"], col2: ["2S"] });

      click("AH");

      expect(stackContents("suit1")).toEqual(["AH"]);
    });

    it("prefers a column with cards to an empty one", () => {
      arrange({ col1: ["8H"], col3: ["9S"] });

      click("8H");

      expect(stackContents("col3")).toEqual(["9S", "8H"]);
    });

    it("prefers an empty column to a free cell", () => {
      arrange({ col1: ["KD", "8H"] });

      click("8H");

      expect(stackContents("col2")).toEqual(["8H"]);
    });

    const fullColumns = {
      col2: ["2S"],
      col3: ["2H"],
      col4: ["2D"],
      col5: ["2C"],
      col6: ["KH"],
      col7: ["QS"],
      col8: ["QC"]
    };

    it("uses a free cell if there's nowhere else", () => {
      arrange({ ...fullColumns, col1: ["KD", "8H"] });

      click("8H");

      expect(stackContents("spaceA")).toEqual(["8H"]);
    });

    it("leaves it alone if there's nowhere at all", () => {
      arrange({
        ...fullColumns,
        col1: ["KD", "8H"],
        spaceA: ["JH"],
        spaceB: ["JD"],
        spaceC: ["JS"],
        spaceD: ["JC"]
      });

      click("8H");

      expect(stackContents("col1")).toEqual(["KD", "8H"]);
    });
  });

  describe("winning", () => {
    const nearlyWon = {
      suit1: upTo("Q", "H"),
      suit2: upTo("Q", "S"),
      suit3: upTo("Q", "D"),
      suit4: upTo("Q", "C"),
      col1: ["KH"],
      col2: ["KS"],
      col3: ["KD"],
      col4: ["KC"]
    };

    it("happens once every suit stack is complete", () => {
      arrange(nearlyWon);

      click("KH");

      expect(suits.map((name) => stackContents(name).length)).toEqual([13, 13, 13, 13]);
      expect(container.querySelector(".congrats")).toBeInTheDocument();
    });

    it("doesn't happen while a card is still to be placed", () => {
      arrange({ ...nearlyWon, col4: ["KC", "5H"] });

      click("KH");

      expect(container.querySelector(".congrats")).toBeNull();
    });

    it("can be followed by another game", () => {
      jest.spyOn(Math, "random").mockReturnValue(0);
      arrange(nearlyWon);
      click("KH");

      fireEvent.click(container.querySelector(".gameOverButtons input"));

      expect(container.querySelector(".congrats")).toBeNull();
      expectFreshDeal();
    });
  });
});
